/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { collection, onSnapshot, addDoc, doc, setDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Student, Teacher, PicketRecord, Attendance } from "../types";
import { triggerNotification } from "./NotificationCenter";
import { BookOpen, CalendarCheck, Clock, FileWarning, Plus, Save, UserX, ClipboardList } from "lucide-react";

export default function PiketDashboard() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [picketLogs, setPicketLogs] = useState<PicketRecord[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);

  // Filter & search states inside Form 2
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [selectedClassFilter, setSelectedClassFilter] = useState("");

  // Input state 1: Guru tidak hadir
  const [absentTeacherId, setAbsentTeacherId] = useState("");
  const [absentTeacherStatus, setAbsentTeacherStatus] = useState<"Alpa" | "Izin" | "Sakit">("Izin");

  // Input state 2: Siswa terlambat / tidak hadir
  const [absentStudentId, setAbsentStudentId] = useState("");
  const [absentStudentStatus, setAbsentStudentStatus] = useState<"Alpa" | "Izin" | "Sakit" | "Terlambat">("Terlambat");

  // Input state 3: Guru menitipkan tugas
  const [taskTeacherId, setTaskTeacherId] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskClass, setTaskClass] = useState("X RPL 1");
  const [taskHours, setTaskHours] = useState("");

  // Compile unique classes dynamic set from loaded students
  const allClasses = Array.from(new Set(students.map(s => s.kelas))).filter(Boolean) as string[];

  // Real-time calculation: Today's date & classes not taken today (absented) by "Guru Mapel"
  const todayString = new Date().toISOString().split("T")[0];
  const mapelAbsentedClasses = Array.from(
    new Set(
      attendances
        .filter(att => att.date === todayString && att.type === "Guru Mapel")
        .map(att => att.kelas)
    )
  );
  const unAbsentedClasses = allClasses.filter(c => !mapelAbsentedClasses.includes(c));

  // Filtered students list based on name search and class dropdown select filters
  const filteredStudents = students.filter(s => {
    const sName = s.nama ? s.nama.toLowerCase() : "";
    const sClass = s.kelas || "";
    const matchesSearch = sName.includes(studentSearchQuery.toLowerCase());
    const matchesClass = selectedClassFilter === "" || sClass === selectedClassFilter;
    return matchesSearch && matchesClass;
  });

  // Dynamically auto-select first student in matching category when filters update
  useEffect(() => {
    if (filteredStudents.length > 0) {
      const exists = filteredStudents.some(s => s.id === absentStudentId);
      if (!exists) {
        setAbsentStudentId(filteredStudents[0].id);
      }
    } else {
      setAbsentStudentId("");
    }
  }, [studentSearchQuery, selectedClassFilter, students]);

  useEffect(() => {
    // Load teachers
    const unsubTeachers = onSnapshot(collection(db, "teachers"), (snap) => {
      const list: Teacher[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Teacher));
      setTeachers(list);
      if (list.length > 0) {
        setAbsentTeacherId(list[0].id);
        setTaskTeacherId(list[0].id);
      }
    }, (err) => handleFirestoreError(err, OperationType.LIST, "teachers"));

    // Load students
    const unsubStudents = onSnapshot(collection(db, "students"), (snap) => {
      const list: Student[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Student));
      setStudents(list);
      if (list.length > 0) {
        setAbsentStudentId(list[0].id);
      }
    }, (err) => handleFirestoreError(err, OperationType.LIST, "students"));

    // Load picket records
    const unsubPicket = onSnapshot(collection(db, "picket_records"), (snap) => {
      const list: PicketRecord[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as PicketRecord));
      setPicketLogs(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "picket_records"));

    // Sync other teacher/piket daily attendance logs to compute un-absented classes 
    const unsubAttendances = onSnapshot(collection(db, "attendances"), (snap) => {
      const list: Attendance[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Attendance));
      setAttendances(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "attendances"));

    return () => {
      unsubTeachers();
      unsubStudents();
      unsubPicket();
      unsubAttendances();
    };
  }, []);

  // Submit Guru Tidak Hadir
  const handleSaveTeacherAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedT = teachers.find(t => t.id === absentTeacherId);
      if (!selectedT) return;

      const recordId = `p_ta_${Date.now()}`;
      await setDoc(doc(db, "picket_records", recordId), {
        id: recordId,
        date: new Date().toISOString().split("T")[0],
        type: "teacher_absence",
        data: {
          teacherName: selectedT.nama,
          status: absentTeacherStatus
        }
      });

      alert(`Sukses mencatat ketidakhadiran Guru ${selectedT.nama}.`);
    } catch (err) {
      alert("Gagal mencatat ketidakhadiran Guru.");
    }
  };

  // Submit Siswa Tidak Hadir / Terlambat
  const handleSaveStudentAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedS = students.find(s => s.id === absentStudentId);
      if (!selectedS) return;

      const today = new Date().toISOString().split("T")[0];
      const recordId = `p_sa_${Date.now()}`;

      // 1. Save in picket record feed
      await setDoc(doc(db, "picket_records", recordId), {
        id: recordId,
        date: today,
        type: "student_picket_attendance",
        data: {
          studentId: selectedS.id,
          studentName: selectedS.nama,
          status: absentStudentStatus
        }
      });

      // 2. ALSO save in central system 'attendances' for BK/Homeroom sync
      const attId = `${today}_piket_${selectedS.id}`;
      const log: Attendance = {
        id: attId,
        studentId: selectedS.id,
        studentName: selectedS.nama,
        kelas: selectedS.kelas,
        date: today,
        status: absentStudentStatus === "Terlambat" ? "Terlambat" : absentStudentStatus,
        teacherName: "Guru Piket Terpilih",
        type: "Guru Piket"
      };
      await setDoc(doc(db, "attendances", attId), log);

      // Trigger automatic Parent alert notification link
      await triggerNotification(
        `Laporan Piket Kehadiran: ${selectedS.nama}`,
        `Siswa ${selectedS.nama} (${selectedS.kelas}) dicatat [${absentStudentStatus}] oleh Guru Piket hari ini.`,
        "student_absence",
        selectedS.id
      );

      alert(`Sukses mencatat absensi murid ${selectedS.nama} oleh Piket.`);
    } catch (err) {
      alert("Gagal menyimpan absensi murid.");
    }
  };

  // Submit Guru Menitipkan Tugas
  const handleSaveTaskHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskHours.trim()) {
      alert("Lengkapi info judul tugas dan jam mengajar!");
      return;
    }

    try {
      const selectedT = teachers.find(t => t.id === taskTeacherId);
      if (!selectedT) return;

      const recordId = `p_task_${Date.now()}`;
      await setDoc(doc(db, "picket_records", recordId), {
        id: recordId,
        date: new Date().toISOString().split("T")[0],
        type: "teacher_task",
        data: {
          teacherName: selectedT.nama,
          taskTitle: taskTitle.trim(),
          kelas: taskClass,
          teachingHours: taskHours.trim()
        }
      });

      alert(`Tugas ${taskTitle} titipan Guru ${selectedT.nama} berhasil disebarkan ke siswa.`);
      setTaskTitle("");
      setTaskHours("");
    } catch (err) {
      alert("Gagal membagikan tugas titipan.");
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        
        {/* Title bar */}
        <div className="border-b border-slate-200 pb-5 mb-6 text-left">
          <div className="flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Petugas Guru Piket Harian
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1 flex items-center gap-2">
            <CalendarCheck className="text-indigo-600 h-7 w-7" />
            Portal Aktivitas Guru Piket
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Kelola tertib sekolah: catat ketidakhadiran guru, kendalikan siswa terlambat/mangkir, dan sebarkan materi tugas kelas kosong.
          </p>
        </div>

        {/* Dynamic inputs blocks */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Form 1: Guru Tidak Hadir */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-2">
                <UserX className="text-rose-500 h-5 w-5" />
                Catat Guru Tidak Berangkat
              </h3>
              <p className="text-xs text-slate-400 mb-4 font-sans">Laporkan jika ada guru berhalangan mengajar agar jadwal kelas bisa dialihkan.</p>

              <form onSubmit={handleSaveTeacherAbsence} className="space-y-4 text-left">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Pilih Nama Guru</label>
                  <select
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    value={absentTeacherId}
                    onChange={(e) => setAbsentTeacherId(e.target.value)}
                  >
                    {teachers.map(t => <option key={t.id} value={t.id}>{t.nama} - ({t.mataPelajaran})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Keterangan Tidak Hadir</label>
                  <div className="flex gap-2">
                    {["Izin", "Sakit", "Alpa"].map(status => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setAbsentTeacherStatus(status as any)}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold border transition ${
                          absentTeacherStatus === status
                            ? "bg-rose-50 border-rose-300 text-rose-700"
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            </div>

            <div className="border-t border-slate-150 pt-4 mt-6">
              <button
                onClick={handleSaveTeacherAbsence}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold leading-6 transition"
              >
                <Save className="h-4 w-4" />
                Simpan Presensi Guru
              </button>
            </div>
          </div>

          {/* Form 2: Siswa Absen / Terlambat */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-2">
                <FileWarning className="text-amber-500 h-5 w-5" />
                Catat Siswa Absen & Terlambat
              </h3>
              <p className="text-xs text-slate-400 mb-4 font-sans">Simpan riwayat anak terlambat atau alpa untuk dilaporkan ke database BK.</p>

              {/* Data kelas yang BELUM DI-ABSEN oleh Guru Mapel */}
              <div className="mb-4 bg-amber-50/70 border border-amber-200/50 rounded-xl p-3">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-amber-800">
                    Kelas Belum Diabsen Mapel Hari Ini:
                  </h4>
                </div>
                {unAbsentedClasses.length === 0 ? (
                  <p className="text-[10px] text-emerald-800 font-bold bg-emerald-50 px-2 py-1 rounded inline-block">
                    ✓ Semua kelas telah diabsen oleh Guru Mapel hari ini.
                  </p>
                ) : (
                  <div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {unAbsentedClasses.map(cls => (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => {
                            setSelectedClassFilter(cls);
                            setStudentSearchQuery("");
                          }}
                          className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded transition duration-155 ${
                            selectedClassFilter === cls
                              ? "bg-amber-600 text-white shadow-sm"
                              : "bg-white text-amber-900 border border-amber-200 hover:bg-amber-100/50"
                          }`}
                          title={`Klik untuk memfilter daftar siswa ke kelas ${cls}`}
                        >
                          {cls}
                        </button>
                      ))}
                    </div>
                    <span className="text-[9px] text-slate-500 block mt-2 leading-relaxed">
                      *Klik nama kelas di atas untuk menyaring siswa. Presensi piket akan otomatis terintegrasi ke Guru BK.
                    </span>
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveStudentAbsence} className="space-y-4 text-left">
                {/* Search & Class Filter Settings */}
                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mb-2">
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">Cari Nama Siswa</label>
                    <input
                      type="text"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                      placeholder="Ketik nama..."
                      value={studentSearchQuery}
                      onChange={(e) => setStudentSearchQuery(e.target.value)}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Filter Kelas</label>
                      {selectedClassFilter && (
                        <button
                          type="button"
                          onClick={() => setSelectedClassFilter("")}
                          className="text-[9px] text-indigo-600 hover:text-indigo-800 font-bold"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <select
                      className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                      value={selectedClassFilter}
                      onChange={(e) => setSelectedClassFilter(e.target.value)}
                    >
                      <option value="">Semua Kelas</option>
                      {allClasses.map(cls => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Pilih Nama Siswa</label>
                  <select
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                    value={absentStudentId}
                    onChange={(e) => setAbsentStudentId(e.target.value)}
                  >
                    {filteredStudents.length === 0 ? (
                      <option value="">-- Tidak ada siswa cocok --</option>
                    ) : (
                      filteredStudents.map(s => (
                        <option key={s.id} value={s.id}>{s.nama} - ({s.kelas})</option>
                      ))
                    )}
                  </select>
                  {filteredStudents.length > 0 && (
                    <span className="text-[10px] text-slate-400 font-sans mt-1 block">
                      Menampilkan {filteredStudents.length} siswa terpilih.
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Status Kehadiran</label>
                  <div className="grid grid-cols-2 gap-2">
                    {["Terlambat", "Alpa", "Izin", "Sakit"].map(status => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setAbsentStudentStatus(status as any)}
                        className={`py-2 rounded-lg text-xs font-bold border transition ${
                          absentStudentStatus === status
                            ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            </div>

            <div className="border-t border-slate-150 pt-4 mt-6">
              <button
                onClick={handleSaveStudentAbsence}
                disabled={!absentStudentId}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-white rounded-lg text-xs font-semibold leading-6 transition ${
                  !absentStudentId ? "bg-slate-300 cursor-not-allowed" : "bg-slate-900 hover:bg-slate-800"
                }`}
              >
                <Save className="h-4 w-4" />
                Simpan Presensi Siswa
              </button>
            </div>
          </div>

          {/* Form 3: Guru Menitipkan Tugas */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-2">
                <BookOpen className="text-indigo-600 h-5 w-5" />
                Sebarkan Guru Titip Tugas
              </h3>
              <p className="text-xs text-slate-400 mb-4 font-sans">Input instruksi / penugasan guru piket untuk kelas yang gurunya berhalangan hadir.</p>

              <form onSubmit={handleSaveTaskHandover} className="space-y-3.5 text-left">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Guru yang Menitipkan</label>
                  <select
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    value={taskTeacherId}
                    onChange={(e) => setTaskTeacherId(e.target.value)}
                  >
                    {teachers.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Kelas</label>
                    <select
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                      value={taskClass}
                      onChange={(e) => setTaskClass(e.target.value)}
                    >
                      <option value="X RPL 1">X RPL 1</option>
                      <option value="X MM 1">X MM 1</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Jam Mengajar</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                      placeholder="Contoh: Jam 1-3"
                      value={taskHours}
                      onChange={(e) => setTaskHours(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Deskripsi Tugas / Judul Tugas</label>
                  <input
                    type="text"
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                    placeholder="Contoh: Kerjakan LKS Hal. 42 Essay No. 1-10 di Kertas polio"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                  />
                </div>
              </form>
            </div>

            <div className="border-t border-slate-150 pt-4 mt-6">
              <button
                onClick={handleSaveTaskHandover}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold leading-6 transition"
              >
                <Save className="h-4 w-4" />
                Sebarkan Tugas Mandiri
              </button>
            </div>
          </div>

        </div>

        {/* Live Feed Feed List */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm mt-8 text-left">
          <h3 className="font-bold text-slate-800 text-sm mb-4 flex items-center gap-1.5">
            <ClipboardList className="text-indigo-600 h-5 w-5" />
            Feed Log Aktivitas & Pelimpahan Tugas Guru Piket Hari Ini
          </h3>

          <div className="space-y-3">
            {picketLogs.length === 0 ? (
              <p className="text-xs text-slate-400 italic text-center py-6">Belum ada aktivitas tercatat hari ini.</p>
            ) : (
              picketLogs.map(log => (
                <div key={log.id} className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between text-xs">
                  <div className="space-y-1">
                    {log.type === "teacher_absence" && (
                      <span className="inline-flex items-center gap-1.5 text-rose-800 font-bold bg-rose-50 px-2.5 py-0.5 rounded-full text-[10px]">
                        GURU TIDAK BERANGKAT: {log.data?.teacherName} [{log.data?.status}]
                      </span>
                    )}
                    {log.type === "student_picket_attendance" && (
                      <span className="inline-flex items-center gap-1.5 text-amber-800 font-bold bg-amber-50 px-2.5 py-0.5 rounded-full text-[10px]">
                        SISWA PIKET KENDALI: {log.data?.studentName} [{log.data?.status}]
                      </span>
                    )}
                    {log.type === "teacher_task" && (
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-indigo-800 font-bold bg-indigo-50 px-2.5 py-0.5 rounded-full text-[10px] mb-1">
                          PELIMPAHAN TUGAS: {log.data?.teacherName} ({log.data?.kelas})
                        </span>
                        <p className="text-slate-600 font-medium pl-1">Judul Tugas: "{log.data?.taskTitle}" | Mengajar: {log.data?.teachingHours}</p>
                      </div>
                    )}
                    {log.type === "teacher_journal" && (
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full text-[10px] mb-1">
                          JURNAL MENGAJAR GURU: {log.data?.teacherName} ({log.data?.kelas})
                        </span>
                        <p className="text-slate-700 font-semibold pl-1">Mata Pelajaran: {log.data?.subject} | Jam: {log.data?.jamMengajar || "n/a"}</p>
                        <p className="text-slate-500 italic pl-1 text-[11px] mt-0.5">Materi: {log.data?.materi}</p>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono font-sans font-semibold pr-2">{log.date}</span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
