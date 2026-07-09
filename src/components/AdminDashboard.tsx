/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { collection, onSnapshot, doc, setDoc, deleteDoc, writeBatch, deleteDoc as firestoreDeleteDoc, getDocs } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Student, Teacher, Homeroom, BK, PiketTeacher, SubjectItem, ClassItem } from "../types";
import { Plus, Download, Upload, RotateCcw, Trash2, Users, Sliders, GraduationCap, School, ShieldAlert, CheckCircle2, Calendar, BookOpen, Layers } from "lucide-react";
import * as XLSX from "xlsx";

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<"siswa" | "guru" | "walikelas" | "bk" | "piket" | "mapel" | "kelas" | "jurnal">("siswa");

  // State Lists
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [homerooms, setHomerooms] = useState<Homeroom[]>([]);
  const [bks, setBks] = useState<BK[]>([]);
  const [pikets, setPikets] = useState<PiketTeacher[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [journals, setJournals] = useState<any[]>([]);

  // Feedback State
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modals / Manual inputs STATE
  const [showAddModal, setShowAddModal] = useState(false);

  // Student Form State
  const [studentForm, setStudentForm] = useState({
    nama: "", nis: "", kelas: "", jurusan: "", username: "", password: "", sppStatus: "Belum Bayar" as "Lunas" | "Belum Bayar", sppAmount: 250000
  });

  // Teacher Form State
  const [teacherForm, setTeacherForm] = useState({
    nama: "", mataPelajaran: "", jadwalMengajar: "", username: "", password: ""
  });

  // Homeroom Form State
  const [homeroomForm, setHomeroomForm] = useState({
    namaWali: "", kelas: ""
  });

  // BK Form State
  const [bkForm, setBkForm] = useState({
    namaBK: "", kelas: "", username: "", password: ""
  });

  // Piket Form State
  const [piketForm, setPiketForm] = useState({
    nama: "", username: "", password: ""
  });

  // Subject Form State
  const [subjectForm, setSubjectForm] = useState({
    namaSubject: ""
  });

  // Class Form State
  const [classForm, setClassForm] = useState({
    namaKelas: ""
  });

  // Listen to Firestore databases in Realtime
  useEffect(() => {
    const unsubStudents = onSnapshot(collection(db, "students"), (snap) => {
      const list: Student[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as Student));
      setStudents(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "students"));

    const unsubTeachers = onSnapshot(collection(db, "teachers"), (snap) => {
      const list: Teacher[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as Teacher));
      setTeachers(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "teachers"));

    const unsubHomerooms = onSnapshot(collection(db, "homerooms"), (snap) => {
      const list: Homeroom[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as Homeroom));
      setHomerooms(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "homerooms"));

    const unsubBK = onSnapshot(collection(db, "bks"), (snap) => {
      const list: BK[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as BK));
      setBks(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "bks"));

    const unsubPiket = onSnapshot(collection(db, "pikets"), (snap) => {
      const list: PiketTeacher[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as PiketTeacher));
      setPikets(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "pikets"));

    const unsubSubjects = onSnapshot(collection(db, "subjects"), (snap) => {
      const list: SubjectItem[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as SubjectItem));
      setSubjects(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "subjects"));

    const unsubClasses = onSnapshot(collection(db, "classes"), (snap) => {
      const list: ClassItem[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as ClassItem));
      // Sort classes alphabetically by name
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      setClasses(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "classes"));

    const unsubJournals = onSnapshot(collection(db, "teaching_journals"), (snap) => {
      const list: any[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id }));
      // Sort by date/timestamp descending
      list.sort((a, b) => b.id.localeCompare(a.id));
      setJournals(list);
    }, (err) => handleFirestoreError(err, OperationType.LIST, "teaching_journals" as any));

    return () => {
      unsubStudents();
      unsubTeachers();
      unsubHomerooms();
      unsubBK();
      unsubPiket();
      unsubSubjects();
      unsubClasses();
      unsubJournals();
    };
  }, []);

  // Quick feedback timer
  const showFeedback = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  // 1. Download Templates Helpers
  const handleDownloadTemplate = () => {
    let headers: string[][] = [];
    let sampleRow: string[][] = [];
    let filename = "";

    if (activeTab === "siswa") {
      headers = [["nama", "nis", "kelas", "jurusan", "username", "password"]];
      sampleRow = [["Doni Saputra", "1011", "X RPL 1", "Rekayasa Perangkat Lunak", "doni1", "pass123"]];
      filename = "template_siswa.xlsx";
    } else if (activeTab === "guru") {
      headers = [["nama Guru", "Mata pelajaran", "jadwal mengajar", "username", "password"]];
      sampleRow = [["Diana Putri, M.Pd.", "Matematika", "Selasa 07:30 - 09:30", "guru2", "pass123"]];
      filename = "template_guru_mapel.xlsx";
    } else if (activeTab === "walikelas") {
      headers = [["nama wali kelas", "kelas"]];
      sampleRow = [["Ahmad Fauzi, S.Pd.", "X RPL 1"]];
      filename = "template_wali_kelas.xlsx";
    } else if (activeTab === "bk") {
      headers = [["nama guru BK", "kelas", "username", "password"]];
      sampleRow = [["Hadi Santoso, S.Psi.", "Semua Kelas", "hadi_bk", "pass123"]];
      filename = "template_bk.xlsx";
    } else if (activeTab === "piket") {
      headers = [["nama Guru Piket", "username", "password"]];
      sampleRow = [["Aris Setiawan, S.Pd.", "piket1", "pass123"]];
      filename = "template_piket.xlsx";
    } else if (activeTab === "mapel") {
      headers = [["nama mata pelajaran"]];
      sampleRow = [["Pendidikan Pancasila"], ["Bahasa Indonesia"], ["Matematika"], ["Fisika"], ["KKTSM 1"], ["KKrpl 1"]];
      filename = "template_mata_pelajaran.xlsx";
    } else if (activeTab === "kelas") {
      headers = [["nama kelas"]];
      sampleRow = [["X RPL 1"], ["X MM 1"], ["XI TSM 1"], ["XII IPS 1"]];
      filename = "template_kelas.xlsx";
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([...headers, ...sampleRow]);
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    XLSX.writeFile(wb, filename);
    showFeedback("success", `Template Excel '${filename}' berhasil diunduh.`);
  };

  // 2. Import Excel Handler
  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const binaryData = evt.target?.result;
        const workbook = XLSX.read(binaryData, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet);

        if (rows.length === 0) {
          showFeedback("error", "Excel kosong atau format salah.");
          return;
        }

        const batch = writeBatch(db);

        if (activeTab === "siswa") {
          rows.forEach((row, idx) => {
            const nisString = String(row.nis || row.NIS || `NIS-${Date.now()}-${idx}`);
            const cleanName = String(row.nama || row.Nama || "Siswa Baru");
            const stRef = doc(db, "students", nisString);
            batch.set(stRef, {
              id: nisString,
              nama: cleanName,
              nis: nisString,
              kelas: String(row.kelas || row.Kelas || "X RPL 1"),
              jurusan: String(row.jurusan || row.Jurusan || "Jurusan Tak Diketahui"),
              username: String(row.username || row.Username || `siswa_${nisString}`),
              password: String(row.password || row.Password || "password123"),
              sppStatus: "Belum Bayar",
              sppAmount: 250000,
              ranking: 0,
              achievements: []
            });
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data Siswa.`);
        } else if (activeTab === "guru") {
          rows.forEach((row, idx) => {
            const cleanName = String(row["nama Guru"] || row.nama_guru || row.Nama || "Guru Baru");
            const username = String(row.username || row.Username || `guru_${Date.now()}_${idx}`);
            const teacherRef = doc(db, "teachers", username);
            batch.set(teacherRef, {
              id: username,
              nama: cleanName,
              mataPelajaran: String(row["Mata pelajaran"] || row.mata_pelajaran || "Mata Pelajaran"),
              jadwalMengajar: String(row["jadwal mengajar"] || row.jadwal_mengajar || "Sesuai Jadwal"),
              username: username,
              password: String(row.password || row.Password || "password123")
            });
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data Guru.`);
        } else if (activeTab === "walikelas") {
          rows.forEach((row, idx) => {
            const className = String(row.kelas || row.Kelas || `K-${Date.now()}-${idx}`);
            const cleanName = String(row["nama wali kelas"] || row.nama_wali || "Wali Baru");
            const wkRef = doc(db, "homerooms", className);
            batch.set(wkRef, {
              id: className,
              namaWali: cleanName,
              kelas: className
            });
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data Wali Kelas.`);
        } else if (activeTab === "bk") {
          rows.forEach((row, idx) => {
            const randomId = `bk_${Date.now()}_${idx}`;
            const cleanName = String(row["nama guru BK"] || row.nama || "BK Baru");
            const bkRef = doc(db, "bks", randomId);
            batch.set(bkRef, {
              id: randomId,
              namaBK: cleanName,
              kelas: String(row.kelas || row.Kelas || "Mendukung Semua Kelas"),
              username: String(row.username || row.Username || `bk_u_${Date.now()}_${idx}`),
              password: String(row.password || row.Password || "password123")
            });
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data BK.`);
        } else if (activeTab === "piket") {
          rows.forEach((row, idx) => {
            const username = String(row.username || row.Username || `piket_u_${Date.now()}_${idx}`);
            const cleanName = String(row["nama Guru Piket"] || row.nama_piket || row.nama || "Guru Piket");
            const piketRef = doc(db, "pikets", username);
            batch.set(piketRef, {
              id: username,
              nama: cleanName,
              username: username,
              password: String(row.password || row.Password || "password123")
            });
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data Guru Piket.`);
        } else if (activeTab === "mapel") {
          rows.forEach((row, idx) => {
            const name = String(row["nama mata pelajaran"] || row.nama || row.name || "Mata Pelajaran Baru").trim();
            const id = name.toLowerCase().replace(/\s+/g, "_");
            if (id) {
              const subRef = doc(db, "subjects", id);
              batch.set(subRef, { id, name });
            }
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data Mata Pelajaran.`);
        } else if (activeTab === "kelas") {
          rows.forEach((row, idx) => {
            const name = String(row["nama kelas"] || row.kelas || row.nama || row.name || "Kelas Baru").trim();
            // Use name formatted cleanly as id
            const id = name.trim().replace(/\s+/g, "_").toLowerCase();
            if (id) {
              const classRef = doc(db, "classes", id);
              batch.set(classRef, { id, name });
            }
          });
          await batch.commit();
          showFeedback("success", `Sukses mengimpor ${rows.length} data Kelas.`);
        }
      } catch (err) {
        console.error("Excel import failed: ", err);
        showFeedback("error", "Gagal memproses file Excel. Cek kolom template.");
      }
    };
    reader.readAsBinaryString(file);
    // Clear input value so file of same name can be uploaded again
    e.target.value = "";
  };

  // 3. Reset Data handler
  const handleResetData = async () => {
    if (!window.confirm(`Apakah Anda yakin ingin mengosongkan database ${activeTab.toUpperCase()}?`)) return;
    try {
      let targetCollection = "";
      if (activeTab === "siswa") targetCollection = "students";
      else if (activeTab === "guru") targetCollection = "teachers";
      else if (activeTab === "walikelas") targetCollection = "homerooms";
      else if (activeTab === "bk") targetCollection = "bks";
      else if (activeTab === "piket") targetCollection = "pikets";
      else if (activeTab === "mapel") targetCollection = "subjects";
      else if (activeTab === "kelas") targetCollection = "classes";

      const snap = await getDocs(collection(db, targetCollection));
      const batch = writeBatch(db);
      snap.forEach((document) => {
        batch.delete(doc(db, targetCollection, document.id));
      });
      await batch.commit();
      showFeedback("success", `Seluruh database ${activeTab.toUpperCase()} berhasil dikosongkan.`);
    } catch (err) {
      console.error(err);
      showFeedback("error", "Gagal melakukan reset data.");
    }
  };

  // 4. Create Entry Manually
  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (activeTab === "siswa") {
        if (!studentForm.nama || !studentForm.nis) throw new Error("Nama dan NIS wajib diisi.");
        const newRef = doc(db, "students", studentForm.nis);
        await setDoc(newRef, {
          id: studentForm.nis,
          ...studentForm,
          ranking: 0,
          achievements: []
        });
        showFeedback("success", `Siswa ${studentForm.nama} berhasil ditambahkan.`);
        setStudentForm({ nama: "", nis: "", kelas: "", jurusan: "", username: "", password: "", sppStatus: "Belum Bayar", sppAmount: 250000 });
      } else if (activeTab === "guru") {
        if (!teacherForm.nama || !teacherForm.username) throw new Error("Nama dan Username wajib diisi.");
        const newRef = doc(db, "teachers", teacherForm.username);
        await setDoc(newRef, {
          id: teacherForm.username,
          ...teacherForm
        });
        showFeedback("success", `Guru ${teacherForm.nama} berhasil ditambahkan.`);
        setTeacherForm({ nama: "", mataPelajaran: "", jadwalMengajar: "", username: "", password: "" });
      } else if (activeTab === "walikelas") {
        if (!homeroomForm.namaWali || !homeroomForm.kelas) throw new Error("Nama Wali dan Kelas wajib diisi.");
        const newRef = doc(db, "homerooms", homeroomForm.kelas);
        await setDoc(newRef, {
          id: homeroomForm.kelas,
          ...homeroomForm
        });
        showFeedback("success", `Wali kelas ${homeroomForm.kelas} berhasil ditambahkan.`);
        setHomeroomForm({ namaWali: "", kelas: "" });
      } else if (activeTab === "bk") {
        if (!bkForm.namaBK || !bkForm.kelas || !bkForm.username || !bkForm.password) {
          throw new Error("Semua kolom (Nama, Pendampingan Kelas, Username, Password) wajib diisi untuk Guru BK.");
        }
        const randomId = bkForm.username.trim();
        const newRef = doc(db, "bks", randomId);
        await setDoc(newRef, {
          id: randomId,
          namaBK: bkForm.namaBK,
          kelas: bkForm.kelas,
          username: bkForm.username.trim(),
          password: bkForm.password
        });
        showFeedback("success", `Guru BK ${bkForm.namaBK} berhasil ditambahkan.`);
        setBkForm({ namaBK: "", kelas: "", username: "", password: "" });
      } else if (activeTab === "piket") {
        if (!piketForm.nama || !piketForm.username || !piketForm.password) {
          throw new Error("Semua kolom (Nama, Username, Password) wajib diisi untuk Guru Piket.");
        }
        const cleanUsername = piketForm.username.trim();
        const newRef = doc(db, "pikets", cleanUsername);
        await setDoc(newRef, {
          id: cleanUsername,
          nama: piketForm.nama,
          username: cleanUsername,
          password: piketForm.password
        });
        showFeedback("success", `Guru Piket ${piketForm.nama} berhasil ditambahkan.`);
        setPiketForm({ nama: "", username: "", password: "" });
      } else if (activeTab === "mapel") {
        if (!subjectForm.namaSubject) {
          throw new Error("Nama mata pelajaran wajib diisi.");
        }
        const id = subjectForm.namaSubject.trim().toLowerCase().replace(/\s+/g, "_");
        const newRef = doc(db, "subjects", id);
        await setDoc(newRef, {
          id,
          name: subjectForm.namaSubject.trim()
        });
        showFeedback("success", `Mata pelajaran ${subjectForm.namaSubject} berhasil ditambahkan.`);
        setSubjectForm({ namaSubject: "" });
      } else if (activeTab === "kelas") {
        if (!classForm.namaKelas) {
          throw new Error("Nama kelas wajib diisi.");
        }
        const id = classForm.namaKelas.trim().replace(/\s+/g, "_").toLowerCase();
        const newRef = doc(db, "classes", id);
        await setDoc(newRef, {
          id,
          name: classForm.namaKelas.trim()
        });
        showFeedback("success", `Kelas ${classForm.namaKelas} berhasil ditambahkan.`);
        setClassForm({ namaKelas: "" });
      }
      setShowAddModal(false);
    } catch (err: any) {
      showFeedback("error", err?.message || "Gagal menambah data.");
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!window.confirm("Hapus baris data ini secara permanen?")) return;
    try {
      let colName = "";
      if (activeTab === "siswa") colName = "students";
      else if (activeTab === "guru") colName = "teachers";
      else if (activeTab === "walikelas") colName = "homerooms";
      else if (activeTab === "bk") colName = "bks";
      else if (activeTab === "piket") colName = "pikets";
      else if (activeTab === "mapel") colName = "subjects";
      else if (activeTab === "kelas") colName = "classes";

      await deleteDoc(doc(db, colName, id));
      showFeedback("success", "Data berhasil dihapus.");
    } catch (err) {
      showFeedback("error", "Gagal menghapus.");
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        {/* Top bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-sans flex items-center gap-2">
              <School className="text-indigo-600 h-7 w-7" />
              Portal Administrasi Administrator Utama
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Manajemen acuan data utama (Siswa, Mata Pelajaran Guru, Wali Kelas, BK) untuk pertukaran posisi guru mapel dan walikelas.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:border-slate-300 bg-white rounded-xl text-xs font-semibold text-slate-700 shadow-sm transition"
            >
              <Download className="h-4 w-4 text-indigo-500" />
              Download Template .xlsx
            </button>

            <label className="inline-flex items-center gap-1.5 px-4 py-2 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 rounded-xl text-xs font-semibold text-indigo-700 shadow-sm transition cursor-pointer">
              <Upload className="h-4 w-4 text-indigo-600" />
              Import Data .xlsx
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportExcel} />
            </label>

            <button
              onClick={handleResetData}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-rose-200 hover:bg-rose-50 rounded-xl text-xs font-semibold text-rose-700 shadow-sm transition"
            >
              <RotateCcw className="h-4 w-4 text-rose-600" />
              Reset Data
            </button>

            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 rounded-xl text-xs font-medium text-white shadow-md transition"
            >
              <Plus className="h-4 w-4 text-teal-400" />
              Tambah Data Manual
            </button>
          </div>
        </div>

        {/* Feedback Messages */}
        {feedback && (
          <div className={`p-4 rounded-xl mb-6 flex items-center gap-2 border ${
            feedback.type === "success" 
              ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}>
            {feedback.type === "success" ? <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" /> : <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0" />}
            <span className="text-xs font-medium">{feedback.text}</span>
          </div>
        )}

        {/* Tab Buttons */}
        <div className="flex flex-wrap gap-2 p-1 bg-slate-200/60 rounded-xl mb-6 shadow-inner max-w-3xl">
          <button
            onClick={() => setActiveTab("siswa")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "siswa" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Siswa ({students.length})
          </button>
          <button
            onClick={() => setActiveTab("guru")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "guru" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Guru Mapel ({teachers.length})
          </button>
          <button
            onClick={() => setActiveTab("walikelas")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "walikelas" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Wali Kelas ({homerooms.length})
          </button>
          <button
            onClick={() => setActiveTab("bk")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "bk" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Guru BK ({bks.length})
          </button>
          <button
            onClick={() => setActiveTab("piket")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "piket" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Guru Piket ({pikets.length})
          </button>
          <button
            onClick={() => setActiveTab("mapel")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "mapel" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Mata Pelajaran ({subjects.length})
          </button>
          <button
            onClick={() => setActiveTab("kelas")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "kelas" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Daftar Kelas ({classes.length})
          </button>
          <button
            onClick={() => setActiveTab("jurnal")}
            className={`px-4 py-2 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "jurnal" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Jurnal Mengajar ({journals.length})
          </button>
        </div>

        {/* Content Lists */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden min-h-[400px]">
          {activeTab === "siswa" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">Nama Siswa</th>
                    <th className="py-4 px-6">NIS</th>
                    <th className="py-4 px-6">Kelas / Jurusan</th>
                    <th className="py-4 px-6">Username</th>
                    <th className="py-4 px-6">Password</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-20 text-center text-slate-400">
                        Belum ada data siswa. Klik 'Tambah Data Manual' atau import .xlsx template.
                      </td>
                    </tr>
                  ) : (
                    students.map(st => (
                      <tr key={st.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-semibold text-slate-900">{st.nama}</td>
                        <td className="py-4 px-6 font-mono text-slate-500">{st.nis}</td>
                        <td className="py-4 px-6 text-slate-600">
                          <span className="bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-md text-[11px] font-medium mr-2">{st.kelas}</span>
                          {st.jurusan}
                        </td>
                        <td className="py-4 px-6 font-mono bg-indigo-50/30 text-indigo-800">{st.username}</td>
                        <td className="py-4 px-6 text-slate-400 font-mono">{st.password}</td>
                        <td className="py-4 px-6">
                          <button onClick={() => handleDeleteItem(st.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "guru" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">Nama Guru</th>
                    <th className="py-4 px-6">Mata Pelajaran</th>
                    <th className="py-4 px-6">Jadwal Mengajar</th>
                    <th className="py-4 px-6">Username</th>
                    <th className="py-4 px-6">Password</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {teachers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-20 text-center text-slate-400">
                        Belum ada data guru mapel terdaftar.
                      </td>
                    </tr>
                  ) : (
                    teachers.map(t => (
                      <tr key={t.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-semibold text-slate-900">{t.nama}</td>
                        <td className="py-4 px-6"><span className="bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-md text-[11px] font-semibold">{t.mataPelajaran}</span></td>
                        <td className="py-4 px-6 text-slate-500">{t.jadwalMengajar}</td>
                        <td className="py-4 px-6 font-mono text-indigo-700">{t.username}</td>
                        <td className="py-4 px-6 font-mono text-slate-400">{t.password}</td>
                        <td className="py-4 px-6">
                          <button onClick={() => handleDeleteItem(t.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "walikelas" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">Nama Wali Kelas</th>
                    <th className="py-4 px-6">Tanggung Jawab Kelas</th>
                    <th className="py-4 px-6">Status Akun Sinkron</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {homerooms.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-20 text-center text-slate-400">
                        Belum ada data wali kelas diatur.
                      </td>
                    </tr>
                  ) : (
                    homerooms.map(wk => {
                      const hasCoincidingAccount = teachers.some(t => t.nama.toLowerCase().includes(wk.namaWali.toLowerCase()) || wk.namaWali.toLowerCase().includes(t.nama.toLowerCase()));
                      return (
                        <tr key={wk.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-4 px-6 font-semibold text-slate-900">{wk.namaWali}</td>
                          <td className="py-4 px-6 font-bold text-slate-800">{wk.kelas}</td>
                          <td className="py-4 px-6">
                            {hasCoincidingAccount ? (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-emerald-100">
                                Terdaftar (Dapat Bertukar Posisi)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-800 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-rose-100">
                                Saja (Tidak Dapat Pertukaran Akun)
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6">
                            <button onClick={() => handleDeleteItem(wk.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "bk" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">Nama Guru BK</th>
                    <th className="py-4 px-6">Pendampingan Kelas</th>
                    <th className="py-4 px-6">Username</th>
                    <th className="py-4 px-6">Password</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {bks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-20 text-center text-slate-400">
                        Belum ada perwakilan BK diatur.
                      </td>
                    </tr>
                  ) : (
                    bks.map(bk => (
                      <tr key={bk.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-semibold text-slate-900">{bk.namaBK}</td>
                        <td className="py-4 px-6 text-slate-500">{bk.kelas}</td>
                        <td className="py-4 px-6 font-mono text-indigo-700">{bk.username || bk.id}</td>
                        <td className="py-4 px-6 font-mono text-slate-400">{bk.password || "---"}</td>
                        <td className="py-4 px-6">
                          <button onClick={() => handleDeleteItem(bk.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "piket" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">Nama Guru Piket</th>
                    <th className="py-4 px-6">Username</th>
                    <th className="py-4 px-6">Password</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {pikets.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-20 text-center text-slate-400">
                        Belum ada Guru Piket diatur.
                      </td>
                    </tr>
                  ) : (
                    pikets.map(pk => (
                      <tr key={pk.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-semibold text-slate-900">{pk.nama}</td>
                        <td className="py-4 px-6 font-mono text-indigo-700">{pk.username}</td>
                        <td className="py-4 px-6 font-mono text-slate-400">{pk.password}</td>
                        <td className="py-4 px-6">
                          <button onClick={() => handleDeleteItem(pk.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "mapel" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">ID / Kode Unik</th>
                    <th className="py-4 px-6">Nama Mata Pelajaran</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {subjects.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-20 text-center text-slate-400">
                        Belum ada data Mata Pelajaran. Tambahkan manual atau import Excel.
                      </td>
                    </tr>
                  ) : (
                    subjects.map(sub => (
                      <tr key={sub.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-mono text-indigo-700 font-semibold">{sub.id}</td>
                        <td className="py-4 px-6 font-semibold text-slate-900">{sub.name}</td>
                        <td className="py-4 px-6">
                          <button onClick={() => handleDeleteItem(sub.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "kelas" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">ID / Kode Unik</th>
                    <th className="py-4 px-6">Nama Kelas</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {classes.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-20 text-center text-slate-400">
                        Belum ada data Kelas. Tambahkan manual atau import Excel.
                      </td>
                    </tr>
                  ) : (
                    classes.map(cl => (
                      <tr key={cl.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-mono text-indigo-700 font-semibold">{cl.id}</td>
                        <td className="py-4 px-6 font-semibold text-slate-900">{cl.name}</td>
                        <td className="py-4 px-6">
                          <button onClick={() => handleDeleteItem(cl.id)} className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "jurnal" && (
            <div className="overflow-x-auto text-left">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase font-sans">
                    <th className="py-4 px-6">Tanggal</th>
                    <th className="py-4 px-6">Nama Guru</th>
                    <th className="py-4 px-6">Mata Pelajaran</th>
                    <th className="py-4 px-6">Kelas</th>
                    <th className="py-4 px-6">Jam Mengajar</th>
                    <th className="py-4 px-6">Judul / Ringkasan Materi</th>
                    <th className="py-4 px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                  {journals.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-20 text-center text-slate-400 font-medium">
                        Belum ada laporan Jurnal Mengajar Harian dari Guru Mapel hari ini.
                      </td>
                    </tr>
                  ) : (
                    journals.map(jr => (
                      <tr key={jr.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-4 px-6 font-mono text-slate-500 font-semibold">{jr.date}</td>
                        <td className="py-4 px-6 font-bold text-slate-900">{jr.teacherName}</td>
                        <td className="py-4 px-6 font-medium text-slate-705">{jr.subject}</td>
                        <td className="py-4 px-6 font-extrabold text-indigo-700">{jr.kelas}</td>
                        <td className="py-4 px-6 font-medium text-slate-600">{jr.jamMengajar || "n/a"}</td>
                        <td className="py-4 px-6 text-slate-600 max-w-sm overflow-hidden text-ellipsis whitespace-nowrap font-medium" title={jr.materi}>
                          {jr.materi}
                        </td>
                        <td className="py-4 px-6">
                          <button
                            onClick={async () => {
                              if (window.confirm("Hapus jurnal ini dari database?")) {
                                try {
                                  await firestoreDeleteDoc(doc(db, "teaching_journals", jr.id));
                                  showFeedback("success", "Jurnal berhasil dihapus.");
                                } catch (e) {
                                  showFeedback("error", "Gagal menghapus jurnal.");
                                }
                              }
                            }}
                            className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Manual Row Addition */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-200">
              <div className="bg-slate-900 px-6 py-4 flex justify-between items-center text-white">
                <h3 className="font-bold text-sm tracking-wide">
                  Tambah Data {activeTab.toUpperCase()} Manual
                </h3>
                <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddManual} className="p-6 space-y-4">
                {activeTab === "siswa" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={studentForm.nama}
                        onChange={(e) => setStudentForm({ ...studentForm, nama: e.target.value })}
                        placeholder="Nama Siswa"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">NIS</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={studentForm.nis}
                          onChange={(e) => setStudentForm({ ...studentForm, nis: e.target.value })}
                          placeholder="Nomor Induk"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Kelas</label>
                        {classes.length > 0 ? (
                          <select
                            required
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500 bg-white font-medium"
                            value={studentForm.kelas}
                            onChange={(e) => setStudentForm({ ...studentForm, kelas: e.target.value })}
                          >
                            <option value="">-- Pilih Kelas --</option>
                            {classes.map(cl => (
                              <option key={cl.id} value={cl.name}>{cl.name}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            required
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                            value={studentForm.kelas}
                            onChange={(e) => setStudentForm({ ...studentForm, kelas: e.target.value })}
                            placeholder="Contoh: X RPL 1"
                          />
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Jurusan</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={studentForm.jurusan}
                        onChange={(e) => setStudentForm({ ...studentForm, jurusan: e.target.value })}
                        placeholder="Contoh: Rekayasa Perangkat Lunak"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Username Login</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={studentForm.username}
                          onChange={(e) => setStudentForm({ ...studentForm, username: e.target.value })}
                          placeholder="Username"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={studentForm.password}
                          onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                          placeholder="Min 6 Karakter"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "guru" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap Guru (Gelar)</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={teacherForm.nama}
                        onChange={(e) => setTeacherForm({ ...teacherForm, nama: e.target.value })}
                        placeholder="Nama Guru"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Mata Pelajaran Utama</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={teacherForm.mataPelajaran}
                        onChange={(e) => setTeacherForm({ ...teacherForm, mataPelajaran: e.target.value })}
                        placeholder="Contoh: Fisika"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Jadwal Mengajar (Hari & Jam)</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={teacherForm.jadwalMengajar}
                        onChange={(e) => setTeacherForm({ ...teacherForm, jadwalMengajar: e.target.value })}
                        placeholder="Contoh: Senin 08:00 - 10:00"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Username Login</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={teacherForm.username}
                          onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value })}
                          placeholder="username"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={teacherForm.password}
                          onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "walikelas" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Wali Kelas (Gelar)</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={homeroomForm.namaWali}
                        onChange={(e) => setHomeroomForm({ ...homeroomForm, namaWali: e.target.value })}
                        placeholder="Masukkan Nama Guru pembina"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Tanggung Jawab Kelas (Kelas)</label>
                      {classes.length > 0 ? (
                        <select
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500 bg-white font-medium"
                          value={homeroomForm.kelas}
                          onChange={(e) => setHomeroomForm({ ...homeroomForm, kelas: e.target.value })}
                        >
                          <option value="">-- Pilih Kelas --</option>
                          {classes.map(cl => (
                            <option key={cl.id} value={cl.name}>{cl.name}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={homeroomForm.kelas}
                          onChange={(e) => setHomeroomForm({ ...homeroomForm, kelas: e.target.value })}
                          placeholder="Contoh: X RPL 1"
                        />
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "bk" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Guru BK</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={bkForm.namaBK}
                        onChange={(e) => setBkForm({ ...bkForm, namaBK: e.target.value })}
                        placeholder="Masukkan Guru BK"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Pendampingan Kelas</label>
                      {classes.length > 0 ? (
                        <select
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500 bg-white font-medium"
                          value={bkForm.kelas}
                          onChange={(e) => setBkForm({ ...bkForm, kelas: e.target.value })}
                        >
                          <option value="">-- Pilih Kelas --</option>
                          <option value="Semua Kelas">Semua Kelas</option>
                          {classes.map(cl => (
                            <option key={cl.id} value={cl.name}>{cl.name}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={bkForm.kelas}
                          onChange={(e) => setBkForm({ ...bkForm, kelas: e.target.value })}
                          placeholder="Contoh: Mendukung Semua Kelas / Kelas XII"
                        />
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Username Login</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={bkForm.username}
                          onChange={(e) => setBkForm({ ...bkForm, username: e.target.value })}
                          placeholder="username"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={bkForm.password}
                          onChange={(e) => setBkForm({ ...bkForm, password: e.target.value })}
                          placeholder="password"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "piket" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Guru Piket</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={piketForm.nama}
                        onChange={(e) => setPiketForm({ ...piketForm, nama: e.target.value })}
                        placeholder="Masukkan Nama Guru Piket"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Username Login</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={piketForm.username}
                          onChange={(e) => setPiketForm({ ...piketForm, username: e.target.value })}
                          placeholder="username"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
                        <input
                          type="text"
                          required
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                          value={piketForm.password}
                          onChange={(e) => setPiketForm({ ...piketForm, password: e.target.value })}
                          placeholder="password"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "mapel" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Mata Pelajaran</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={subjectForm.namaSubject}
                        onChange={(e) => setSubjectForm({ namaSubject: e.target.value })}
                        placeholder="Contoh: Pemrograman Web / Bahasa Jawa"
                      />
                    </div>
                  </div>
                )}

                {activeTab === "kelas" && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Kelas</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                        value={classForm.namaKelas}
                        onChange={(e) => setClassForm({ namaKelas: e.target.value })}
                        placeholder="Contoh: X RPL 1 / XI TSM 1"
                      />
                    </div>
                  </div>
                )}

                <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 rounded-lg"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 rounded-lg shadow-md"
                  >
                    Simpan Baris Baru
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
