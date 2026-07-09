/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { collection, onSnapshot, doc, updateDoc, query, where } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Student, Grade, Attendance, Announcement, BKProblem } from "../types";
import { triggerNotification } from "./NotificationCenter";
import { BookOpen, CalendarCheck, CheckCircle2, DollarSign, FileSpreadsheet, FileText, Megaphone, Receipt, Search, Award, TrendingUp, History, AlertTriangle } from "lucide-react";

interface StudentDashboardProps {
  loggedInStudentId?: string;
}

export default function StudentDashboard({ loggedInStudentId }: StudentDashboardProps = {}) {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState(loggedInStudentId || "");
  const [activeStudent, setActiveStudent] = useState<Student | null>(null);

  // Synced data states for child
  const [grades, setGrades] = useState<Grade[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [bkProblems, setBkProblems] = useState<BKProblem[]>([]);

  // Simulation state
  const [payingSPP, setPayingSPP] = useState(false);

  useEffect(() => {
    // 1. Fetch Students lists for easy switcher / parent search
    const unsubStudents = onSnapshot(collection(db, "students"), (snap) => {
      const list: Student[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Student));
      setStudents(list);
      if (list.length > 0) {
        if (loggedInStudentId) {
          setSelectedStudentId(loggedInStudentId);
        } else if (!selectedStudentId) {
          setSelectedStudentId(list[0].id);
        }
      }
    }, (err) => handleFirestoreError(err, OperationType.LIST, "students"));

    // 2. Announcements
    const unsubAnnounce = onSnapshot(collection(db, "announcements"), (snap) => {
      const list: Announcement[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Announcement));
      setAnnouncements(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "announcements"));

    return () => {
      unsubStudents();
      unsubAnnounce();
    };
  }, []);

  // Sync details for active selected student/child
  useEffect(() => {
    const current = students.find(st => st.id === selectedStudentId);
    if (current) {
      setActiveStudent(current);

      // Fetch grades of selected student
      const unsubGrades = onSnapshot(
        query(collection(db, "grades"), where("studentId", "==", selectedStudentId)),
        (snap) => {
          const list: Grade[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as Grade));
          setGrades(list);
        }
      );

      // Fetch attendances of selected student
      const unsubAttendances = onSnapshot(
        query(collection(db, "attendances"), where("studentId", "==", selectedStudentId)),
        (snap) => {
          const list: Attendance[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as Attendance));
          setAttendances(list);
        }
      );

      // Fetch BK problems of selected student
      const unsubProblems = onSnapshot(
        query(collection(db, "bk_problems"), where("studentId", "==", selectedStudentId)),
        (snap) => {
          const list: BKProblem[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as BKProblem));
          setBkProblems(list);
        }
      );

      return () => {
        unsubGrades();
        unsubAttendances();
        unsubProblems();
      };
    }
  }, [selectedStudentId, students]);

  // Calculate Attendance Percentage based on REAL stats (Hadir / total log sessions)
  // Total presence percentage formula: Hadir / total logged * 100
  const getAttendanceStats = () => {
    if (attendances.length === 0) return { percent: 100, present: 0, total: 0 };
    const present = attendances.filter(att => att.status === "Hadir").length;
    const percent = Math.round((present / attendances.length) * 100);
    return { percent, present, total: attendances.length };
  };

  const attStats = getAttendanceStats();

  // Instant SPP Payment Simulator
  const handlePaySPPSimulator = async () => {
    if (!activeStudent) return;
    setPayingSPP(true);
    try {
      const stRef = doc(db, "students", activeStudent.id);
      await updateDoc(stRef, {
        sppStatus: "Lunas"
      });

      await triggerNotification(
        `Pembayaran Berhasil: ${activeStudent.nama}`,
        `Invoice SPP Bulanan sebesar Rp 250.000 atas nama ${activeStudent.nama} dinyatakan LUNAS.`,
        "grade_update",
        activeStudent.id
      );

      alert("Transaksi Sukses! Pembayaran SPP terkonfirmasi lunas.");
    } catch (err) {
      alert("Gagal memproses pembayaran.");
    } finally {
      setPayingSPP(false);
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        
        {/* Top select bar for parents */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm text-left">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-1.5 leading-6">
              <Search className="text-indigo-600 h-5 w-5" />
              Portal Orang Tua & Wali Murid
            </h2>
            <p className="text-slate-400 text-xs font-sans">Pilih atau cari NIS anak Anda untuk melihat laporan rapor harian, absensi terintegrasi, dan pembayaran SPP secara langsung.</p>
          </div>

          {!loggedInStudentId ? (
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <span className="text-xs text-slate-500 font-semibold shrink-0">Nama Siswa / Anak:</span>
              <select
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 w-full sm:w-64"
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
              >
                {students.map(st => (
                  <option key={st.id} value={st.id}>{st.nama} - ({st.kelas})</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center bg-indigo-50 border border-indigo-150 rounded-2xl px-3.5 py-1.5 gap-2 text-indigo-900 font-sans">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
              <span className="text-[10.5px] font-extrabold uppercase tracking-wide">Akun Siswa Terkoneksi</span>
            </div>
          )}
        </div>

        {activeStudent ? (
          <div className="space-y-8">
            
            {/* Child summary layout cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">

              {/* Total performance score */}
              <div className="bg-gradient-to-tr from-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-sm text-left flex flex-col justify-between">
                <div>
                  <span className="text-[10px] text-indigo-300 font-bold uppercase tracking-wider block">Prestasi / Ranking Kelas</span>
                  <div className="text-3xl font-extrabold tracking-tight mt-1 flex items-center gap-1">
                    {activeStudent.ranking ? (
                      <>
                        <Award className="h-7 w-7 text-amber-400" />
                        Peringkat #{activeStudent.ranking}
                      </>
                    ) : (
                      <span className="text-slate-400 text-base font-semibold">Belum Diklasifikasi</span>
                    )}
                  </div>
                </div>
                <div className="border-t border-slate-800/80 pt-3 mt-4">
                  <span className="text-[10px] text-slate-300 block">Jurusan: {activeStudent.jurusan}</span>
                  <span className="text-[10px] text-slate-300 block">Identitas: {activeStudent.nama} ({activeStudent.nis})</span>
                </div>
              </div>

              {/* Attendance percentage indicator */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm text-left flex flex-col justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Kehadiran (Absensi Mengajar)</span>
                  <div className="text-3xl font-extrabold tracking-tight mt-1 text-teal-600 font-sans">
                    {attStats.percent}%
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-3 mt-4">
                  <p className="text-[10px] text-slate-500 font-medium">Hadir: <span className="font-bold text-teal-600">{attStats.present} kali</span> dari total {attStats.total} sesi KBM harian</p>
                </div>
              </div>

              {/* Permasalahan Siswa (BK Problem Notes) Widget */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm text-left flex flex-col md:col-span-2">
                <div className="flex justify-between items-start border-b border-slate-100 pb-2 mb-3">
                  <div>
                    <span className="text-[10px] text-indigo-600 font-extrabold uppercase tracking-widest block font-display">Bimbingan Konseling & Disiplin</span>
                    <h4 className="text-sm font-bold text-slate-800 mt-0.5">Permasalahan Siswa BK</h4>
                  </div>
                  <div>
                    {bkProblems.length === 0 ? (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                        <CheckCircle2 className="h-3 w-3" /> Bebas Pelanggaran
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold animate-pulse">
                        <AlertTriangle className="h-3 w-3" /> {bkProblems.length} Masalah Aktif
                      </span>
                    )}
                  </div>
                </div>

                <div className="overflow-y-auto max-h-[140px] space-y-2 pr-1 custom-scrollbar">
                  {bkProblems.length === 0 ? (
                    <div className="py-4 text-center">
                      <p className="text-xs font-semibold text-emerald-700 font-sans">
                        ✓ Siswa bersih dari catatan masalah BK. Menunjukkan konsistensi disiplin & perilaku baik!
                      </p>
                    </div>
                  ) : (
                    bkProblems.map((prob) => (
                      <div key={prob.id} className="p-2.5 bg-amber-50/40 border border-amber-200/50 rounded-xl flex items-start gap-2 text-xs">
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-amber-950 font-sans text-[11px] leading-snug">
                            {prob.problemDescription}
                          </p>
                          <span className="text-[9px] text-slate-400 mt-1 block font-mono">
                            Tanggal Catat: {prob.createdAt ? new Date(prob.createdAt).toLocaleDateString("id-ID", { day: 'numeric', month: 'short', year: 'numeric' }) : "---"}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="border-t border-slate-100 pt-2 mt-auto text-[10px] text-slate-400 leading-normal">
                  *Catatan terupdate secara otomatis dari database bimbingan konseling dan diteruskan langsung ke Wali Kelas.
                </div>
              </div>

            </div>

            {/* Main content split */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Rapor Nilai Akademik (Columns 1 & 2) */}
              <div className="lg:col-span-2 space-y-6 text-left">
                
                {/* Nilai Tugas Dan Ujian */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                  <h3 className="font-bold text-slate-850 text-sm mb-1 flex items-center gap-1.5">
                    <FileSpreadsheet className="text-indigo-600 h-5 w-5" />
                    Lembar Catatan Nilai Tugas & Ujian Akademik
                  </h3>
                  <p className="text-xs text-slate-400 mb-4 font-sans">Laporan transparansi nilai harian, mingguan, UTS, dan UAS/ASAJ milik siswa terupdate.</p>

                  <div className="space-y-4">
                    {grades.length === 0 ? (
                      <p className="text-xs text-slate-400 italic text-center py-8">Belum ada input nilai akademik dari guru pengampu.</p>
                    ) : (
                      grades.map(gd => {
                        const harianAvg = gd.harian && gd.harian.length > 0 ? (gd.harian.reduce((a, b) => a + b, 0) / gd.harian.length) : 0;
                        const mingguanAvg = gd.mingguan && gd.mingguan.length > 0 ? (gd.mingguan.reduce((a, b) => a + b, 0) / gd.mingguan.length) : 0;
                        const finalScore = Math.round((harianAvg * 0.3) + (mingguanAvg * 0.2) + (gd.uts * 0.25) + (gd.uas * 0.25));

                        return (
                          <div key={gd.id} className="bg-slate-50/50 border border-slate-150 rounded-xl p-4 space-y-3">
                            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                              <span className="font-bold text-xs text-slate-850">{gd.subject}</span>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-slate-400">Nilai Rapor Akhir:</span>
                                <span className={`text-xs font-extrabold px-2 py-0.5 rounded ${finalScore >= 75 ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
                                  {finalScore} (KKM: 75)
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                              <div>
                                <span className="text-slate-400 text-[10px] block font-medium">Tugas Harian</span>
                                <span className="font-mono text-slate-700 font-semibold">{gd.harian?.join(" / ") || "—"}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] block font-medium">Nilai Mingguan</span>
                                <span className="font-mono text-slate-700 font-semibold">{gd.mingguan?.join(" / ") || "—"}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] block font-medium">Asesmen Tengah (UTS)</span>
                                <span className="font-mono font-bold text-slate-700">{gd.uts}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] block font-medium">Asesmen Akhir (ASAJ)</span>
                                <span className="font-mono font-bold text-slate-700">{gd.uas}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Achievements block */}
                {activeStudent.achievements && activeStudent.achievements.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                    <h3 className="font-bold text-slate-850 text-sm mb-3 flex items-center gap-1.5">
                      <Award className="text-amber-500 h-5 w-5" />
                      Sertifikat Penghargaan & Prestasi Sekolah Siswa
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {activeStudent.achievements.map((ach, idx) => (
                        <div key={idx} className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-semibold">
                          <CheckCircle2 className="h-4 w-4 text-amber-500" />
                          {ach}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>

              {/* Informational Bulletins: Announcements & Feed (Column 3) */}
              <div className="space-y-6 text-left">
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                  <h3 className="font-bold text-slate-850 text-sm mb-1 flex items-center gap-1.5">
                    <Megaphone className="text-indigo-600 h-5 w-5" />
                    Papan Pengumuman Sekolah
                  </h3>
                  <p className="text-xs text-slate-400 mb-4">Informasi regulasi, tanggal libur nasional, dan agenda kegiatan dari pihak administrasi sekolah.</p>

                  <div className="space-y-4">
                    {announcements.length === 0 ? (
                      <p className="text-xs text-slate-400 italic text-center py-6">Belum ada pengumuman baru yang disebarkan.</p>
                    ) : (
                      announcements.map(ann => (
                        <div key={ann.id} className="p-3.5 bg-indigo-50/40 rounded-xl border border-indigo-100 space-y-2">
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="font-bold text-indigo-800 tracking-wide bg-indigo-100 px-2 py-0.5 rounded uppercase">{ann.category}</span>
                            <span className="text-slate-400 font-mono">{ann.date}</span>
                          </div>
                          <h4 className="font-bold text-xs text-slate-900">{ann.title}</h4>
                          <p className="text-[11px] text-slate-600 leading-relaxed font-normal">
                            {ann.content}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Live child logs */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                  <h3 className="font-bold text-slate-850 text-sm mb-1 flex items-center gap-1.5">
                    <TrendingUp className="text-emerald-600 h-5 w-5" />
                    Arsip Riwayat KBM Harian
                  </h3>
                  <p className="text-xs text-slate-400 mb-3">Logs presensi kegiatan belajar mengajar.</p>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {attendances.length === 0 ? (
                      <p className="text-[10px] text-slate-400 py-4 italic text-center">Belum ada riwayat presensi tercatat.</p>
                    ) : (
                      attendances.map(att => (
                        <div key={att.id} className="flex justify-between items-center p-2 bg-slate-50 border border-slate-100 rounded-lg text-[11px]">
                          <div>
                            <span className="font-semibold text-slate-800">{new Date(att.date).toLocaleDateString("id", { weekday: "long", day: "numeric", month: "short" })}</span>
                            <span className="text-[10px] text-slate-400 block">Dicatat: {att.teacherName} (Role: {att.type})</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            att.status === "Hadir" ? "bg-emerald-100 text-emerald-800"
                              : att.status === "Sakit" ? "bg-amber-100 text-amber-800"
                              : att.status === "Izin" ? "bg-blue-100 text-blue-800"
                              : "bg-rose-100 text-rose-800 animate-pulse"
                          }`}>
                            {att.status.toUpperCase()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

            </div>

          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 py-24 text-center text-slate-400">
            <Search className="h-12 w-12 mx-auto text-slate-300 mb-2" />
            <p className="text-sm">Silakan pilih NIS siswa di atas untuk memuat portal interaktif Orang Tua secara real-time.</p>
          </div>
        )}

      </div>
    </div>
  );
}
