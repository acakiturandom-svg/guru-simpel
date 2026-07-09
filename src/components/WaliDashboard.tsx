/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { collection, query, where, onSnapshot, doc, updateDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Student, Grade, BKProblem } from "../types";
import { Award, Briefcase, ChevronRight, GraduationCap, ShieldAlert, SwitchCamera, Trophy, User, Download } from "lucide-react";
import * as XLSX from "xlsx";

interface WaliDashboardProps {
  waliClass: string; // The class they supervise, e.g. "X RPL 1"
  teacherName: string;
  onSwitchToMapel: () => void;
}

export default function WaliDashboard({ waliClass, teacherName, onSwitchToMapel }: WaliDashboardProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [bkProblems, setBkProblems] = useState<BKProblem[]>([]);

  // Award Modal state
  const [selectedStudentForAward, setSelectedStudentForAward] = useState<Student | null>(null);
  const [awardRank, setAwardRank] = useState(1);
  const [awardText, setAwardText] = useState("");
  const [customAchievementText, setCustomAchievementText] = useState("");

  // Load class-focused data
  useEffect(() => {
    // Class students
    const qS = query(collection(db, "students"), where("kelas", "==", waliClass));
    const unsubStudents = onSnapshot(qS, (snap) => {
      const list: Student[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Student));
      setStudents(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "students"));

    // Grades
    const unsubGrades = onSnapshot(collection(db, "grades"), (snap) => {
      const list: Grade[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as Grade));
      setGrades(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "grades"));

    // BK Problem logs belonging to students in this class
    const qP = query(collection(db, "bk_problems"), where("kelas", "==", waliClass));
    const unsubProblems = onSnapshot(qP, (snap) => {
      const list: BKProblem[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as BKProblem));
      setBkProblems(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "bk_problems"));

    return () => {
      unsubStudents();
      unsubGrades();
      unsubProblems();
    };
  }, [waliClass]);

  // Input Data Siswa Berprestasi
  const handleSaveAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentForAward) return;

    try {
      const stRef = doc(db, "students", selectedStudentForAward.id);
      const existingAchievements = selectedStudentForAward.achievements || [];
      const newAchievements = [...existingAchievements];
      if (customAchievementText.trim()) {
        newAchievements.push(customAchievementText.trim());
      }

      await updateDoc(stRef, {
        ranking: Number(awardRank),
        achievements: newAchievements
      });

      alert(`Sukses mencatat prestasi & ranking ${awardRank} atas nama ${selectedStudentForAward.nama}!`);
      setSelectedStudentForAward(null);
      setCustomAchievementText("");
    } catch (err) {
      alert("Gagal memperbarui prestasi siswa.");
    }
  };

  const handleDownloadRekap = () => {
    if (students.length === 0) {
      alert("Tidak ada data siswa untuk diunduh.");
      return;
    }

    // Determine all subjects from matching grades, or fallback to known mapels
    const classStudentIds = students.map(s => s.id);
    const relatedGrades = grades.filter(g => classStudentIds.includes(g.studentId));
    
    let uniqueSubjects = Array.from(new Set(relatedGrades.map(g => g.subject)));
    if (uniqueSubjects.length === 0) {
      uniqueSubjects = ["Fisika", "Matematika"];
    }

    const dataRows: any[] = [];

    students.forEach((st, idx) => {
      const row: any = {
        "No": idx + 1,
        "NIS": st.nis,
        "Nama Siswa": st.nama,
        "Kelas": st.kelas,
        "Jurusan": st.jurusan || "-",
      };

      let totalAverageVal = 0;
      let gradedSubjectsCount = 0;

      uniqueSubjects.forEach(subject => {
        const sGrade = relatedGrades.find(g => g.studentId === st.id && g.subject === subject);
        
        const harianArr = sGrade?.harian || [];
        const mingguanArr = sGrade?.mingguan || [];
        const utsVal = sGrade?.uts !== undefined && sGrade.uts !== null ? sGrade.uts : null;
        const uasVal = sGrade?.uas !== undefined && sGrade.uas !== null ? sGrade.uas : null;

        const avgHarian = harianArr.length > 0 ? (harianArr.reduce((a, b) => a + b, 0) / harianArr.length) : null;
        const avgMingguan = mingguanArr.length > 0 ? (mingguanArr.reduce((a, b) => a + b, 0) / mingguanArr.length) : null;

        row[`${subject} - Rerata Harian`] = avgHarian !== null ? Number(avgHarian.toFixed(1)) : "-";
        row[`${subject} - Rerata Mingguan`] = avgMingguan !== null ? Number(avgMingguan.toFixed(1)) : "-";
        row[`${subject} - UTS`] = utsVal !== null ? utsVal : "-";
        row[`${subject} - UAS`] = uasVal !== null ? uasVal : "-";

        let subCount = 0;
        let subSum = 0;
        if (avgHarian !== null) { subSum += avgHarian; subCount++; }
        if (avgMingguan !== null) { subSum += avgMingguan; subCount++; }
        if (utsVal !== null) { subSum += utsVal; subCount++; }
        if (uasVal !== null) { subSum += uasVal; subCount++; }

        const subjectAverage = subCount > 0 ? (subSum / subCount) : null;
        row[`${subject} - Rerata Akhir`] = subjectAverage !== null ? Number(subjectAverage.toFixed(1)) : "-";

        if (subjectAverage !== null) {
          totalAverageVal += subjectAverage;
          gradedSubjectsCount++;
        }
      });

      row["Rerata Keseluruhan Mapel"] = gradedSubjectsCount > 0 ? Number((totalAverageVal / gradedSubjectsCount).toFixed(1)) : "-";
      row["Ranking Kelas"] = st.ranking ? `Peringkat ${st.ranking}` : "-";
      row["Daftar Prestasi"] = st.achievements && st.achievements.length > 0 ? st.achievements.join(", ") : "-";

      dataRows.push(row);
    });

    const worksheet = XLSX.utils.json_to_sheet(dataRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Nilai Siswa");

    // Adjust column widths automatically
    worksheet["!cols"] = Array(25).fill({ wch: 20 });

    XLSX.writeFile(workbook, `Rekap_Nilai_Kelas_${waliClass.replace(/\s+/g, "_")}.xlsx`);
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Akun Wali Kelas
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1 flex items-center gap-2">
              <GraduationCap className="text-indigo-600 h-7 w-7" />
              Sistem Wali Kelas: {teacherName} <span className="text-slate-400 font-normal">({waliClass})</span>
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Rekapitulasi nilai multi-mata pelajaran, pantau pengaduan BK, dan sematkan klasifikasi prestasi / ranking murid.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleDownloadRekap}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 rounded-xl text-xs font-bold text-white shadow-md transition"
            >
              <Download className="h-4 w-4" />
              Download Rekap Nilai
            </button>

            <button
              onClick={onSwitchToMapel}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 rounded-xl text-xs font-semibold text-white shadow-md transition"
            >
              <SwitchCamera className="h-4 w-4 text-emerald-400" />
              Beralih Sebagai Guru Mapel
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Matrix Nilai Harian Seluruh Mapel (Left Side) - Nilai Harian */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="font-bold text-slate-800 text-sm mb-1 flex items-center gap-1.5">
                <Briefcase className="text-indigo-600 h-5 w-5" />
                Matriks Nilai Harian Seluruh Mata Pelajaran ({waliClass})
              </h3>
              <p className="text-xs text-slate-400 mb-4">Nilai harian siswa diambil real-time dari data input pihak guru mata pelajaran pengampu.</p>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] font-semibold uppercase">
                      <th className="py-2.5 px-4">Nama Siswa</th>
                      <th className="py-2.5 px-4">NIS</th>
                      <th className="py-2.5 px-4 text-center">Fisika (Harian)</th>
                      <th className="py-2.5 px-4 text-center">Matematika (Harian)</th>
                      <th className="py-2.5 px-4 text-center">Alokasi Prestasi</th>
                    </tr>
                    <tr className="bg-slate-100/50 text-[9px] text-slate-400">
                      <th className="py-1 px-4"></th>
                      <th className="py-1 px-4"></th>
                      <th className="py-1 px-4 text-center">H1 / H2 / H3</th>
                      <th className="py-1 px-4 text-center">H1 / H2 / H3</th>
                      <th className="py-1 px-4 text-center">Trophy / Pencapaian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {students.map(st => {
                      // Fetch physics grades
                      const physGrade = grades.find(g => g.studentId === st.id && g.subject === "Fisika");
                      const physH = physGrade ? physGrade.harian || [] : [];

                      // Fetch math grades
                      const mathGrade = grades.find(g => g.studentId === st.id && g.subject === "Matematika");
                      const mathH = mathGrade ? mathGrade.harian || [] : [];

                      return (
                        <tr key={st.id} className="hover:bg-slate-50/50">
                          <td className="py-4 px-4 font-bold text-slate-900">{st.nama}</td>
                          <td className="py-4 px-4 font-mono text-slate-400">{st.nis}</td>
                          {/* Physics Daily Grades */}
                          <td className="py-4 px-4 text-center text-slate-600 font-mono">
                            {physH.length > 0 ? (
                              <span className="bg-slate-100 px-2 py-1 rounded text-[10px]">
                                {physH.join(" / ")}
                              </span>
                            ) : <span className="text-slate-300 italic text-[11px]">Belum diinput</span>}
                          </td>
                          {/* Mathematics Daily Grades */}
                          <td className="py-4 px-4 text-center text-slate-600 font-mono">
                            {mathH.length > 0 ? (
                              <span className="bg-slate-100 px-2 py-1 rounded text-[10px]">
                                {mathH.join(" / ")}
                              </span>
                            ) : <span className="text-slate-300 italic text-[11px]">Belum diinput</span>}
                          </td>
                          {/* Ranking / Achievements column */}
                          <td className="py-4 px-4 text-center">
                            <div className="flex flex-col items-center gap-1">
                              {st.ranking ? (
                                <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[9px] font-bold px-2 py-0.5 rounded-full">
                                  <Trophy className="h-3 w-3" /> Rank {st.ranking}
                                </span>
                              ) : null}
                              <button
                                onClick={() => setSelectedStudentForAward(st)}
                                className="text-[10px] text-indigo-600 hover:underline font-semibold"
                              >
                                {st.ranking ? "Edit Prestasi" : "+ Set Prestasi / Rank"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Achievements List */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="font-bold text-slate-800 text-sm mb-3 flex items-center gap-1.5">
                <Trophy className="text-amber-500 h-5 w-5" />
                Daftar Prestasi & Siswa Berprestasi ({waliClass})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {students.filter(st => st.ranking || (st.achievements && st.achievements.length > 0)).length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 col-span-2 text-center">Belum ada siswa berprestasi yang disematkan.</p>
                ) : (
                  students.filter(st => st.ranking || (st.achievements && st.achievements.length > 0)).map(st => (
                    <div key={st.id} className="bg-gradient-to-br from-indigo-50/40 to-indigo-100/10 border border-indigo-100 rounded-xl p-4 flex gap-3">
                      <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600 h-fit">
                        <Award className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-xs text-slate-900">{st.nama}</h4>
                        <p className="text-[10px] text-slate-500 font-medium">Rank Kelas: <span className="text-indigo-600 font-bold">{st.ranking || "Biasa"}</span></p>
                        {st.achievements && st.achievements.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {st.achievements.map((ach, aIdx) => (
                              <span key={aIdx} className="block text-[10px] text-slate-600 bg-white border border-slate-200/60 px-2 py-0.5 rounded">
                                ● {ach}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Siswa Bermasalah from BK logs (Right Side) */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="font-bold text-slate-800 text-sm mb-1 flex items-center gap-1.5 text-rose-700">
                <ShieldAlert className="text-rose-500 h-5 w-5 animate-pulse" />
                Laporan BK: Pantauan Siswa Bermasalah
              </h3>
              <p className="text-xs text-slate-400 mb-4 font-sans">Daftar laporan pengaduan pelanggaran atau hambatan siswa yang diunggah oleh Guru BK.</p>

              <div className="space-y-3">
                {bkProblems.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-100 rounded-xl bg-slate-50/50">
                    Siswa bersih aman, tidak ada pengaduan BK masuk seminggu terakhir.
                  </div>
                ) : (
                  bkProblems.map(prob => (
                    <div key={prob.id} className="p-3.5 bg-rose-50/50 rounded-xl border border-rose-100 space-y-2 text-left">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-xs text-slate-900">{prob.studentName}</span>
                        <span className="text-[9px] bg-rose-100 text-rose-800 font-bold px-1.5 py-0.5 rounded uppercase">Pelanggaran</span>
                      </div>
                      <p className="text-[11px] text-rose-700 leading-relaxed font-medium">
                        "{prob.problemDescription}"
                      </p>
                      <span className="text-[9px] text-slate-400 block font-mono">
                        Dilaporkan: {new Date(prob.createdAt).toLocaleDateString("id")}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Award Input Modal */}
        {selectedStudentForAward && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden text-slate-800 animate-in fade-in zoom-in-95">
              <div className="bg-indigo-950 px-6 py-4 text-white flex justify-between items-center">
                <h3 className="font-bold text-xs">Input Form Siswa Berprestasi & Ranking</h3>
                <button onClick={() => setSelectedStudentForAward(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>

              <form onSubmit={handleSaveAchievement} className="p-6 space-y-4 text-left">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Siswa</label>
                  <input type="text" readOnly className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700" value={selectedStudentForAward.nama} />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-1">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Ranking Akademik</label>
                    <select
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-bold"
                      value={awardRank}
                      onChange={(e) => setAwardRank(parseInt(e.target.value) || 0)}
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                      <option value="5">5</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Tambah Penghargaan Lainnya</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                      placeholder="Contoh: Juara 1 Desain Web"
                      value={customAchievementText}
                      onChange={(e) => setCustomAchievementText(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setSelectedStudentForAward(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 rounded-lg"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 rounded-lg shadow-md"
                  >
                    Simpan Prestasi
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
