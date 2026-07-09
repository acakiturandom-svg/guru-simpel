/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { collection, query, where, getDocs, setDoc, doc, addDoc, onSnapshot, updateDoc, writeBatch, deleteDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Student, Grade, Attendance, RPPMod, QuestionBank, Question } from "../types";
import { triggerNotification } from "./NotificationCenter";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from "recharts";
import { BookOpen, Calendar, Cpu, Download, FileText, LayoutIcon, FileSpreadsheet, Plus, Save, Sparkles, SwitchCamera, Upload, UserCheck, BarChart4, Sliders, Trash2 } from "lucide-react";
import * as XLSX from "xlsx";
import { asBlob } from "html-docx-js-typescript";

interface TeacherMapelDashboardProps {
  teacherName: string;
  teacherId: string;
  isHomoRoomRegistered: boolean;
  onSwitchToHomeroom: () => void;
}

export default function TeacherMapelDashboard({ teacherName, teacherId, isHomoRoomRegistered, onSwitchToHomeroom }: TeacherMapelDashboardProps) {
  const [activeTab, setActiveTab] = useState<"absensi" | "rpp" | "soal" | "prota" | "nilai" | "rekap_absensi">("absensi");
  const [classList, setClassList] = useState<string[]>(["X RPL 1", "X MM 1"]);
  const [selectedClass, setSelectedClass] = useState<string>("X RPL 1");

  // New Scheduling and settings states
  const [showScheduleSettings, setShowScheduleSettings] = useState(false);
  const [customAlert, setCustomAlert] = useState<{ title: string; message: string; type: "error" | "success" | "warning" } | null>(null);
  const [dbSubjects, setDbSubjects] = useState<any[]>([]);
  const [teacherSchedules, setTeacherSchedules] = useState<any[]>([]);
  const [currentDateState, setCurrentDateState] = useState(new Date());

  // Form states for schedule
  const [formDay, setFormDay] = useState<"SENIN" | "SELASA" | "RABU" | "KAMIS" | "JUMAT">("SENIN");
  const [formStartHour, setFormStartHour] = useState(1);
  const [formEndHour, setFormEndHour] = useState(1);
  const [formSubject, setFormSubject] = useState("");
  const [formClass, setFormClass] = useState("");
  const [journalSubject, setJournalSubject] = useState("");
  const [journalJamMengajar, setJournalJamMengajar] = useState("");
  const [journalClass, setJournalClass] = useState("");
  const [customJournalSubject, setCustomJournalSubject] = useState("");

  // Core Data States
  const [students, setStudents] = useState<Student[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [mapelRecaps, setMapelRecaps] = useState<any[]>([]);
  const [recapSearch, setRecapSearch] = useState("");
  const [recapClassFilter, setRecapClassFilter] = useState("");
  const [recapStatusFilter, setRecapStatusFilter] = useState("");

  // Local Interactive States
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [absensiMap, setAbsensiMap] = useState<Record<string, "Hadir" | "Sakit" | "Izin" | "Alpa" | "Terlambat">>({});
  const [jurnalMateri, setJurnalMateri] = useState("");

  // RPP Form
  const [rppTopic, setRppTopic] = useState("");
  const [rppAdditional, setRppAdditional] = useState("");
  const [generatedRPP, setGeneratedRPP] = useState("");
  const [savedRPPs, setSavedRPPs] = useState<RPPMod[]>([]);
  const [uploadedTemplateName, setUploadedTemplateName] = useState("");
  const [uploadedTemplateContent, setUploadedTemplateContent] = useState("");
  const [rppClass, setRppClass] = useState("");
  const [rppSubject, setRppSubject] = useState("");

  // LKPD State
  const [generatedLKPD, setGeneratedLKPD] = useState("");
  const [generatingLKPD, setGeneratingLKPD] = useState(false);
  const [previewMode, setPreviewMode] = useState<"rpp" | "lkpd">("rpp");

  // Sync custom RPP target Class and Subject
  useEffect(() => {
    if (selectedClass) {
      setRppClass(selectedClass);
    }
  }, [selectedClass]);

  useEffect(() => {
    const activeScheds = teacherSchedules.filter(s => s.kelas === selectedClass && s.subject);
    if (activeScheds.length > 0) {
      setRppSubject(activeScheds[0].subject);
    } else if (formSubject) {
      setRppSubject(formSubject);
    } else if (dbSubjects.length > 0) {
      setRppSubject(dbSubjects[0].name);
    }
  }, [selectedClass, teacherSchedules, formSubject, dbSubjects]);

  // Bank Soal State
  const [soalTopic, setSoalTopic] = useState("");
  const [soalCount, setSoalCount] = useState(5);
  const [generatedQuestions, setGeneratedQuestions] = useState<Question[]>([]);
  const [savedBanks, setSavedBanks] = useState<QuestionBank[]>([]);
  const [importFeedback, setImportFeedback] = useState("");

  // Prota & Prosem State
  const [protaList, setProtaList] = useState([
    { kompetensi: "Algoritma Pemrograman Dasar", jp: 18, semester: "Ganjil" },
    { kompetensi: "Basis Data Relasional", jp: 24, semester: "Ganjil" },
    { kompetensi: "Pemrograman Web Berorientasi Objek", jp: 36, semester: "Genap" }
  ]);

  // CP -> TP -> IPK & ATP Generator States
  const [rppSubTab, setRppSubTab] = useState<"rpp_ai" | "matrix_cp">("rpp_ai");
  const [cpSubject, setCpSubject] = useState("");
  const [cpClass, setCpClass] = useState("");
  const [cpFase, setCpFase] = useState("F");
  const [cpSemesterOption, setCpSemesterOption] = useState("4");
  const [cpSchoolName, setCpSchoolName] = useState(() => localStorage.getItem("guru_simpel_school_name") || "SMK YPT 2 Purbalingga");
  const [cpExtraText, setCpExtraText] = useState("");
  const [uploadedPdfBase64, setUploadedPdfBase64] = useState("");
  const [uploadedPdfName, setUploadedPdfName] = useState("");
  const [uploadedPdfMimeType, setUploadedPdfMimeType] = useState("");
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [matrixData, setMatrixData] = useState<any>(null);
  const [activeCpTab, setActiveCpTab] = useState<"matriks" | "atp">("matriks");

  // Load students belonging to class
  useEffect(() => {
    const q = query(collection(db, "students"), where("kelas", "==", selectedClass));
    const unsubscribeSt = onSnapshot(q, (snap) => {
      const list: Student[] = [];
      snap.forEach(d => {
        list.push({ ...d.data(), id: d.id } as Student);
      });
      setStudents(list);

      // Prepopulate attendance status map
      const initialAbs: Record<string, "Hadir" | "Sakit" | "Izin" | "Alpa" | "Terlambat"> = {};
      list.forEach(st => {
        initialAbs[st.id] = "Hadir";
      });
      setAbsensiMap(initialAbs);
    });

    return () => unsubscribeSt();
  }, [selectedClass]);

  // Load grades
  useEffect(() => {
    const unsubscribeGr = onSnapshot(collection(db, "grades"), (snap) => {
      const list: Grade[] = [];
      snap.forEach(d => {
        list.push({ ...d.data(), id: d.id } as Grade);
      });
      setGrades(list);
    });
    return () => unsubscribeGr();
  }, []);

  // Sync classes, subjects, teacher schedules, and timer
  useEffect(() => {
    const unsubscribeClass = onSnapshot(collection(db, "classes"), (snap) => {
      const classes: string[] = [];
      snap.forEach(d => {
        const data = d.data();
        if (data.name) {
          classes.push(data.name);
        }
      });
      if (classes.length === 0) {
        // Fallback to homerooms
        getDocs(collection(db, "homerooms")).then(homeroomSnap => {
          const hrClasses: string[] = [];
          homeroomSnap.forEach(h => {
            const data = h.data();
            if (data.kelas) hrClasses.push(data.kelas);
          });
          const finalClasses = hrClasses.length > 0 ? Array.from(new Set(hrClasses)).sort() : ["X RPL 1", "X MM 1"];
          setClassList(finalClasses);
          if (finalClasses.length > 0) {
            setFormClass(finalClasses[0]);
          }
        }).catch(() => {
          const defaultClasses = ["X RPL 1", "X MM 1"];
          setClassList(defaultClasses);
          setFormClass(defaultClasses[0]);
        });
      } else {
        const finalClasses = Array.from(new Set(classes)).sort((a,b) => a.localeCompare(b, undefined, {numeric: true}));
        setClassList(finalClasses);
        if (finalClasses.length > 0) {
          setFormClass(finalClasses[0]);
        }
      }
    });

    const unsubscribeSub = onSnapshot(collection(db, "subjects"), (snap) => {
      const list: any[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id }));
      setDbSubjects(list);
      if (list.length > 0) {
        setFormSubject(list[0].name);
      }
    });

    const q = query(collection(db, "teacher_schedules"), where("teacherId", "==", teacherId));
    const unsubscribeSched = onSnapshot(q, (snap) => {
      const list: any[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id }));
      setTeacherSchedules(list);
    });

    const intervalTimer = setInterval(() => {
      setCurrentDateState(new Date());
    }, 5000);

    return () => {
      unsubscribeClass();
      unsubscribeSub();
      unsubscribeSched();
      clearInterval(intervalTimer);
    };
  }, [teacherId]);

  // Sync selectedClass to only match teaching schedule classes
  useEffect(() => {
    const teachingClasses = Array.from(new Set(teacherSchedules.map(sc => String(sc.kelas || "")))) as string[];
    teachingClasses.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    if (teachingClasses.length > 0) {
      if (!teachingClasses.includes(selectedClass)) {
        setSelectedClass(teachingClasses[0]);
      }
    } else {
      if (selectedClass !== "") {
        setSelectedClass("");
      }
    }
  }, [teacherSchedules, selectedClass]);



  // Sync saved RPPs & Soal
  useEffect(() => {
    const unsubRpp = onSnapshot(collection(db, "rpp_mods"), (snap) => {
      const list: RPPMod[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as RPPMod));
      setSavedRPPs(list.filter(item => item.teacherId === teacherId));
    });

    const unsubBanks = onSnapshot(collection(db, "question_bank"), (snap) => {
      const list: QuestionBank[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() } as QuestionBank));
      setSavedBanks(list.filter(item => item.teacherId === teacherId));
    });

    return () => {
      unsubRpp();
      unsubBanks();
    };
  }, [teacherId]);

  // Sync Mapel Attendance Recaps
  useEffect(() => {
    const q = query(collection(db, "mapel_attendance_recap"), where("teacherId", "==", teacherId));
    const unsubscribeRecaps = onSnapshot(q, (snap) => {
      const list: any[] = [];
      snap.forEach(d => {
        list.push({ ...d.data(), id: d.id });
      });
      // Sort descending by timestamp
      list.sort((a, b) => b.timestamp - a.timestamp);
      setMapelRecaps(list);
    }, (err) => {
      console.error("Gagal sinkronisasi rekap mapel:", err);
    });
    return () => unsubscribeRecaps();
  }, [teacherId]);

  // 1. Submit Attendance Daily Log
  const handleSaveAbsensi = async () => {
    if (!selectedClass) {
      alert("Silakan pilih kelas terlebih dahulu.");
      return;
    }
    setSaving(true);
    try {
      const today = new Date().toISOString().split("T")[0];

      // Check if attendance for this class is already submitted today
      const q = query(
        collection(db, "attendances"),
        where("date", "==", today),
        where("kelas", "==", selectedClass)
      );
      const querySnap = await getDocs(q);
      const isAlreadySubmitted = !querySnap.empty;

      const batch = writeBatch(db);
      const currentTimeString = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

      for (const st of students) {
        const attId = `${today}_${selectedClass}_${st.id}`;
        const status = absensiMap[st.id] || "Hadir";

        // Save to BK/Admin main collection ONLY if this is the first submission of today
        if (!isAlreadySubmitted) {
          const log: Attendance = {
            id: attId,
            studentId: st.id,
            studentName: st.nama,
            kelas: selectedClass,
            date: today,
            status: status,
            teacherName: teacherName,
            type: "Guru Mapel"
          };
          batch.set(doc(db, "attendances", attId), log);

          // Real-time alerts for unexcused/late student to parental stream
          if (status === "Alpa" || status === "Sakit" || status === "Izin" || status === "Terlambat") {
            await triggerNotification(
              `Laporan Absensi: ${st.nama}`,
              `Siswa ${st.nama} (${selectedClass}) dicatat [${status}] pada jam pelajaran Guru ${teacherName}.`,
              "student_absence",
              st.id
            );
          }
        }

        // ALWAYS save to mapel_attendance_recap (The dedicated teacher history)
        const recapId = `recap_${today}_${selectedClass}_${st.id}_${Date.now()}`;
        const recapLog = {
          id: recapId,
          studentId: st.id,
          studentName: st.nama,
          studentNis: st.nis || "",
          kelas: selectedClass,
          date: today,
          timestamp: Date.now(),
          status: status,
          teacherId: teacherId,
          teacherName: teacherName,
          subject: journalSubject || formSubject || "Mata Pelajaran",
          timeString: currentTimeString,
          submissionType: isAlreadySubmitted ? "Lanjutan (Hanya Guru Mapel)" : "Utama (BK & Admin)"
        };
        batch.set(doc(db, "mapel_attendance_recap", recapId), recapLog);
      }

      // Add teaching journal entry
      if (jurnalMateri.trim()) {
        const finalSubject = journalSubject || "Mata Pelajaran";
        const finalClass = journalClass || selectedClass || "n/a";
        const finalJam = journalJamMengajar || "n/a";

        const journalId = `j_${Date.now()}`;
        const journalPayload = {
          id: journalId,
          teacherId: teacherId,
          teacherName: teacherName,
          subject: finalSubject || "Mata Pelajaran",
          kelas: finalClass,
          date: today,
          materi: jurnalMateri,
          jamMengajar: finalJam,
          timestamp: Date.now()
        };
        
        // Save to teaching_journals for admin portal & general reporting
        batch.set(doc(db, "teaching_journals", journalId), journalPayload);

        // Save to picket_records so guru piket sees it in real-time feed
        const piketRecordId = `p_journal_${Date.now()}`;
        batch.set(doc(db, "picket_records", piketRecordId), {
          id: piketRecordId,
          date: today,
          type: "teacher_journal",
          data: {
            teacherId: teacherId,
            teacherName: teacherName,
            subject: finalSubject || "Mata Pelajaran",
            kelas: finalClass,
            jamMengajar: finalJam,
            materi: jurnalMateri,
            timestamp: Date.now()
          }
        });

        // Trigger real-time system notification for everyone (admin/piket/bk/etc)
        await triggerNotification(
          `Jurnal Mengajar: ${teacherName}`,
          `Mengisi jurnal mapel [${finalSubject || "Mata Pelajaran"}] kelas ${finalClass} (${finalJam}).`,
          "student_absence",
          "all"
        );

        setJurnalMateri("");
        setJournalSubject("");
        setJournalClass("");
        setJournalJamMengajar("");
        setCustomJournalSubject("");
      }

      await batch.commit();

      if (isAlreadySubmitted) {
        alert("Presensi lanjutan hari ini berhasil disimpan ke Rekap Kehadiran Guru Mapel (Dihindari reduplikasi data BK & Admin).");
      } else {
        alert("Presensi UTAMA hari ini berhasil disimpan dan otomatis disalurkan ke portal BK, Admin & Rekap Guru Mapel.");
      }
    } catch (err) {
      console.error(err);
      alert("Gagal menyimpan absensi harian.");
    } finally {
      setSaving(false);
    }
  };

  // Download Rekap Kehadiran to Excel (.xlsx)
  const handleDownloadRecapExcel = (dataToExport: any[]) => {
    if (dataToExport.length === 0) {
      alert("Tidak ada data rekap presensi untuk diunduh.");
      return;
    }

    const formattedData = dataToExport.map((item, idx) => ({
      "No": idx + 1,
      "Tanggal": item.date,
      "Waktu": item.timeString || "-",
      "Kelas": item.kelas,
      "Mata Pelajaran": item.subject || "-",
      "NIS": item.studentNis || "-",
      "Nama Siswa": item.studentName,
      "Status Kehadiran": item.status,
      "Tipe Pengiriman": item.submissionType || "Utama",
      "Guru Pengajar": item.teacherName
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(formattedData);
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Presensi");
    XLSX.writeFile(wb, `Rekap_Presensi_Mapel_${teacherName.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  // Delete Recap Entry
  const handleDeleteRecap = async (recapId: string) => {
    if (window.confirm("Apakah Anda yakin ingin menghapus catatan presensi ini dari rekap?")) {
      try {
        await deleteDoc(doc(db, "mapel_attendance_recap", recapId));
        alert("Catatan presensi berhasil dihapus.");
      } catch (err) {
        console.error("Gagal menghapus:", err);
        alert("Gagal menghapus catatan.");
      }
    }
  };

  interface DeepLearningRPP {
    sekolah?: string;
    namaGuru?: string;
    materi?: string;
    mataPelajaran?: string;
    kelasSemester?: string;
    alokasiWaktu?: string;
    identifikasi?: {
      pesertaDidik?: string;
      materiPelajaranDetail?: string;
      dplActive?: number[];
      capaianPembelajaran?: string;
    };
    desainPembelajaran?: {
      lintasDisiplinIlmu?: string;
      tujuanPembelajaran?: string;
      topikPembelajaran?: string;
      praktikPedagogis?: string;
      kemitraanPembelajaran?: string;
      lingkunganPembelajaran?: string;
      pemanfaatanDigital?: string;
      awal?: string;
    };
    pengalamanBelajar?: {
      memahami?: string;
      mengaplikasi?: string;
      merefleksi?: string;
      penutup?: string;
    };
    asesmenPembelajaran?: {
      asesmenAwal?: string;
      asesmenProses?: string;
      asesmenAkhir?: string;
    };
  }

  const generateOfficialRPP_HTML = (data: DeepLearningRPP, isForWord: boolean = false) => {
    const dplList = [
      { id: 1, label: "Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa", prefix: "DPL 1" },
      { id: 2, label: "Kewargaan", prefix: "DPL 2" },
      { id: 3, label: "Penalaran Kritis", prefix: "DPL 3" },
      { id: 4, label: "Kreativitas", prefix: "DPL 4" },
      { id: 5, label: "Kolaborasi", prefix: "DPL 5" },
      { id: 6, label: "Kemandirian", prefix: "DPL 6" },
      { id: 7, label: "Kesehatan", prefix: "DPL 7" },
      { id: 8, label: "Komunikasi", prefix: "DPL 8" }
    ];

    const renderDplCell = (item: typeof dplList[0]) => {
      const isActive = data.identifikasi?.dplActive?.includes(item.id);
      const checkSymbol = isActive ? "[X]" : "[ ]";
      
      if (isForWord) {
        return `
          <td style="width: 50%; padding: 4px; vertical-align: top; font-family: 'Calibri', sans-serif; font-size: 9.5pt;">
            <table style="width: 100%; border: none; margin: 0; padding: 0; border-collapse: collapse;">
              <tr>
                <td style="width: 25px; font-size: 14pt; padding: 0; vertical-align: top; line-height: 1; font-family: 'Courier New', monospace; font-weight: bold; color: ${isActive ? '#0d9488' : '#71717a'};">${checkSymbol}</td>
                <td style="padding: 0 0 0 4px; vertical-align: top; line-height: 1.2;">
                  <div style="font-weight: bold; color: #000000; font-size: 9.5pt;">${item.prefix}</div>
                  <div style="color: #475569; font-size: 8pt; font-weight: normal;">${item.label}</div>
                </td>
              </tr>
            </table>
          </td>
        `;
      } else {
        return `
          <div class="flex items-start gap-1.5 p-1 text-left">
            <span class="text-xs font-bold leading-none select-none ${isActive ? 'text-teal-600 font-bold' : 'text-slate-350'}">${checkSymbol}</span>
            <div class="text-[10px] leading-tight">
              <span class="font-extrabold block text-slate-800">${item.prefix}</span>
              <span class="text-slate-500 text-[9px] font-normal">${item.label}</span>
            </div>
          </div>
        `;
      }
    };

    const dplCol1 = dplList.slice(0, 4);
    const dplCol2 = dplList.slice(4, 8);

    const getDplHtmlTable = () => {
      if (isForWord) {
        let rowsHtml = "";
        for (let i = 0; i < 4; i++) {
          rowsHtml += `
            <tr>
              ${renderDplCell(dplCol1[i])}
              ${renderDplCell(dplCol2[i])}
            </tr>
          `;
        }
        return `<table style="width: 100%; border-collapse: collapse; border: none; margin: 0; padding: 0;">${rowsHtml}</table>`;
      } else {
        let col1Html = dplCol1.map(item => renderDplCell(item)).join("");
        let col2Html = dplCol2.map(item => renderDplCell(item)).join("");
        return `
          <div class="grid grid-cols-2 gap-2 p-1.5">
            <div class="space-y-1.5">${col1Html}</div>
            <div class="space-y-1.5">${col2Html}</div>
          </div>
        `;
       }
    };

    // Helper styles for cell alignment
    const tableStyle = isForWord
      ? `width: 100%; border-collapse: collapse; border: 1.5px solid #000000; font-family: 'Calibri', 'Arial', sans-serif; font-size: 10pt; line-height: 1.35; color: #000000; margin-top: 15px; margin-bottom: 20px;`
      : `width: 100%; border-collapse: collapse; border: 1.5px solid #000000; font-size: 10.5px; line-height: 1.45; color: #1e293b;`;

    const leftHeaderStyle = isForWord
      ? `width: 15%; border: 1.5px solid #000000; font-size: 10.5pt; font-weight: bold; font-family: 'Calibri', 'Arial', sans-serif; text-align: center; vertical-align: middle; background-color: #f3f4f6; color: #000000; padding: 12px;`
      : `width: 12%; border: 1.5px solid #000000; font-size: 11px; font-weight: bold; text-align: center; vertical-align: middle; background-color: #f8fafc; color: #000005; padding: 12px; writing-mode: vertical-lr; transform: rotate(180deg);`;

    const secondColHeaderStyle = isForWord
      ? `width: 25%; border: 1.5px solid #000000; font-weight: bold; font-family: 'Calibri', sans-serif; padding: 6px 8px; background-color: #f9fafb; vertical-align: middle; color: #000000; text-align: left; font-size: 10pt;`
      : `width: 25%; border: 1.5px solid #000000; font-weight: bold; padding: 8px; bg-slate-50 text-slate-800 text-left vertical-align: middle;`;

    const contentCellStyle = isForWord
      ? `border: 1.5px solid #000000; padding: 6px 8px; vertical-align: top; text-align: justify; color: #000000; font-size: 10pt;`
      : `border: 1.5px solid #000000; padding: 8px; vertical-align: top; text-align: justify; color: #334155;`;

    const separatorRowStyle = isForWord
      ? `border: 1.5px solid #000000; background-color: #e5e7eb; padding: 6px 8px; text-align: left; font-weight: bold; color: #000000; font-size: 10pt;`
      : `border: 1.5px solid #000000; background-color: #f1f5f9; padding: 8px; text-align: center; font-weight: bold; color: #0f172a;`;

    const pageBreakAttr = isForWord
      ? `style="page-break-before: always; clear: both; mso-break-type: section-break;"`
      : `class="border-t-4 border-dashed border-teal-400 pt-6 mt-8"`;

    const titleHeader = `
      <div style="text-align: center; font-family: 'Calibri', 'Arial', sans-serif; margin-bottom: 20px;">
        <h2 style="font-size: 13pt; font-weight: bold; color: #000000; margin: 0 0 12px 0; letter-spacing: 0.5px; text-align: center;">PERENCANAAN PEMBELAJARAN MENDALAM</h2>
        
        <table style="width: 100%; border: none; font-size: 9.5pt; text-align: left; font-family: 'Calibri', sans-serif; line-height: 1.35; margin: 0 auto; border-collapse: collapse;">
          <tr>
            <td style="width: 150px; font-weight: bold; padding: 1px 0;">SEKOLAH</td>
            <td style="width: 15px; padding: 1px 0;">:</td>
            <td style="padding: 1px 0; font-weight: bold;">${data.sekolah || "SMK YPT 2 Purbalingga"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">NAMA GURU</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.namaGuru || "Rubi Hartanto, S.T."}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">MATERI</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.materi || "-"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">MATA PELAJARAN</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.mataPelajaran || "-"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">KELAS / SEMESTER</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.kelasSemester || "-"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">ALOKASI WAKTU</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.alokasiWaktu || "2 JP (2 x 45 Menit)"}</td>
          </tr>
        </table>
      </div>
    `;

    const page1TableHtml = `
      <table style="${tableStyle}">
        <!-- IDENTIFIKASI SECTION -->
        <tr>
          <td rowspan="4" style="${leftHeaderStyle}">IDENTIFIKASI</td>
          <td style="${secondColHeaderStyle}">Peserta Didik</td>
          <td style="${contentCellStyle}">${data.identifikasi?.pesertaDidik || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Materi Pelajaran</td>
          <td style="${contentCellStyle}">${data.identifikasi?.materiPelajaranDetail || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Dimensi Profil Lulusan (DPL)</td>
          <td style="${contentCellStyle}">${getDplHtmlTable()}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Capaian Pembelajaran</td>
          <td style="${contentCellStyle}">${data.identifikasi?.capaianPembelajaran || "-"}</td>
        </tr>
        
        <!-- DESAIN PEMBELAJARAN SECTION -->
        <tr>
          <td rowspan="8" style="${leftHeaderStyle}">DESAIN PEMBELAJARAN</td>
          <td style="${secondColHeaderStyle}">Lintas Disiplin Ilmu</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.lintasDisiplinIlmu || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Tujuan Pembelajaran</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.tujuanPembelajaran || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Topik Pembelajaran</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.topikPembelajaran || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Praktik Pedagogis</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.praktikPedagogis || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Kemitraan Pembelajaran</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.kemitraanPembelajaran || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Lingkungan Pembelajaran</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.lingkunganPembelajaran || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Pemanfaatan Digital</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.pemanfaatanDigital || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Awal</td>
          <td style="${contentCellStyle}">${data.desainPembelajaran?.awal || "-"}</td>
        </tr>
      </table>
    `;

    const page2TableHtml = `
      <table style="${tableStyle}">
        <!-- PENGALAMAN BELAJAR SECTION -->
        <tr>
          <td rowspan="6" style="${leftHeaderStyle}">PENGALAMAN BELAJAR</td>
          <td colspan="2" style="${separatorRowStyle}">Inti Pembelajaran</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Memahami</td>
          <td style="${contentCellStyle}">${data.pengalamanBelajar?.memahami || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Mengaplikasi</td>
          <td style="${contentCellStyle}">${data.pengalamanBelajar?.mengaplikasi || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Merefleksi</td>
          <td style="${contentCellStyle}">${data.pengalamanBelajar?.merefleksi || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Penutup</td>
          <td style="${contentCellStyle}">${data.pengalamanBelajar?.penutup || "-"}</td>
        </tr>
        <tr>
          <td colspan="2" style="${contentCellStyle} font-style: italic; font-size: 8.5pt; color: #475569; text-align: center; background-color: #f9fafb;">
            Tahap akhir dalam proses pembelajaran yang bertujuan memberikan umpan balik yang konstruktif kepada siswa atas pengalaman belajar yang telah dilakukan, menyimpulkan pembelajaran, dan siswa terlibat dalam perencanaan pembelajaran selanjutnya.
          </td>
        </tr>

        <!-- ASESMEN PEMBELAJARAN SECTION -->
        <tr>
          <td rowspan="3" style="${leftHeaderStyle}">ASESMEN PEMBELAJARAN</td>
          <td style="${secondColHeaderStyle}">Asesmen pada Awal Pembelajaran</td>
          <td style="${contentCellStyle}">${data.asesmenPembelajaran?.asesmenAwal || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Asesmen pada Proses Pembelajaran</td>
          <td style="${contentCellStyle}">${data.asesmenPembelajaran?.asesmenProses || "-"}</td>
        </tr>
        <tr>
          <td style="${secondColHeaderStyle}">Asesmen pada Akhir Pembelajaran</td>
          <td style="${contentCellStyle}">${data.asesmenPembelajaran?.asesmenAkhir || "-"}</td>
        </tr>
      </table>
    `;

    const signatureHtml = isForWord
      ? `
        <table style="width: 100%; border: none; margin-top: 40px; font-family: 'Calibri', sans-serif; font-size: 10pt; line-height: 1.4;">
          <tr>
            <td style="width: 50%; padding: 4px; vertical-align: top; text-align: left;">
              Mengetahui,<br/>
              Kepala Sekolah<br/><br/><br/><br/><br/>
              <strong>......................................................</strong><br/>
              NIP. ...............................................
            </td>
            <td style="width: 50%; padding: 4px; vertical-align: top; text-align: right;">
              Purbalingga, ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}<br/>
              Guru Mata Pelajaran<br/><br/><br/><br/><br/>
              <strong>${data.namaGuru || "Rubi Hartanto, S.T."}</strong><br/>
              NIP/NUPTK. ....................................
            </td>
          </tr>
        </table>
      `
      : `
        <div class="mt-8 border-t border-slate-200 pt-6">
          <div class="grid grid-cols-2 gap-8 text-xs font-medium text-slate-700">
            <div class="text-left space-y-1">
              <p class="text-slate-405 font-medium text-slate-500">Mengetahui,</p>
              <p class="font-bold text-slate-800 text-xs">Kepala Sekolah</p>
              <div class="h-16"></div>
              <p class="font-bold text-slate-850 underline">......................................................</p>
              <p class="text-[10px] text-slate-400">NIP. ...............................................</p>
            </div>
            <div class="text-right space-y-1">
              <p class="text-slate-405 font-medium text-slate-500">Purbalingga, ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</p>
              <p class="font-bold text-slate-800 text-xs">Guru Mata Pelajaran</p>
              <div class="h-16"></div>
              <p class="font-bold text-slate-850 underline">${data.namaGuru || "Rubi Hartanto, S.T."}</p>
              <p class="text-[10px] text-slate-400">NIP/NUPTK. ....................................</p>
            </div>
          </div>
        </div>
      `;

    if (isForWord) {
      return `
        ${titleHeader}
        ${page1TableHtml}
        <br ${pageBreakAttr} />
        <div style="margin-top: 30px;"></div>
        <div style="text-align: center; font-family: 'Calibri', 'Arial', sans-serif; margin-bottom: 15px;">
          <h2 style="font-size: 13pt; font-weight: bold; color: #000000; margin: 0 0 10px 0; text-transform: uppercase; text-align: center;">PERENCANAAN PEMBELAJARAN MENDALAM (Lanjutan)</h2>
        </div>
        ${page2TableHtml}
        ${signatureHtml}
      `;
    } else {
      // Preview in React
      return `
        <div class="space-y-8 font-sans w-full">
          <!-- Page 1 Preview -->
          <div class="bg-white rounded-xl border border-slate-250 p-4 md:p-8 w-full max-w-4xl mx-auto shadow-sm">
            <div class="flex justify-between items-center border-b border-slate-100 pb-3 mb-6">
              <span class="text-[9.5px] font-extrabold uppercase py-1 px-3 rounded-full bg-teal-50 text-teal-700 tracking-wider">Halaman 1: Identifikasi & Desain</span>
              <span class="text-[9px] text-slate-400 font-medium">Dimensi Cetak Kertas A4 (Halaman 1)</span>
            </div>
            ${titleHeader}
            <div class="overflow-x-auto border border-slate-100 rounded-lg">
              ${page1TableHtml}
            </div>
          </div>
 
          <!-- Page Break Line -->
          <div class="flex items-center justify-center gap-3 py-2 text-slate-400 my-2 w-full">
            <div class="border-t-2 border-dashed border-slate-200 flex-grow"></div>
            <span class="text-[10px] font-bold tracking-wide text-slate-500 uppercase bg-slate-100 px-3 py-1 rounded-md">Batas Halaman Cetak (Page Break)</span>
            <div class="border-t-2 border-dashed border-slate-200 flex-grow"></div>
          </div>
 
          <!-- Page 2 Preview -->
          <div class="bg-white rounded-xl border border-slate-250 p-4 md:p-8 w-full max-w-4xl mx-auto shadow-sm">
            <div class="flex justify-between items-center border-b border-slate-100 pb-3 mb-6">
              <span class="text-[9.5px] font-extrabold uppercase py-1 px-3 rounded-full bg-teal-55 text-teal-700 tracking-wider">Halaman 2: Pengalaman Belajar & Asesmen</span>
              <span class="text-[9px] text-slate-400 font-medium font-bold">Dimensi Cetak Kertas A4 (Halaman 2)</span>
            </div>
            <div class="text-center font-bold text-xs uppercase mb-4 text-slate-800 tracking-wide">PERENCANAAN PEMBELAJARAN MENDALAM (Lanjutan)</div>
            <div class="overflow-x-auto border border-slate-100 rounded-lg">
              ${page2TableHtml}
            </div>
            ${signatureHtml}
          </div>
        </div>
      `;
    }
  };

  // Elegant Markdown-to-HTML converter with precise CSS style supporting bold, lists, and tables
  const convertMarkdownToHtml = (markdownContent: string, isForWordDownload: boolean = false) => {
    if (!markdownContent) return "";
    
    // Clean carrier returns
    const cleanedMarkdown = markdownContent.replace(/\r/g, "");
    
    // Split into logical paragraph blocks
    const blocks = cleanedMarkdown.split(/\n\n+/);
    
    return blocks
      .map(block => {
        let trimmed = block.trim();
        if (!trimmed) return "";
        
        // Inline bold replacements: **text** or __text__ -> strong
        trimmed = trimmed.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
        trimmed = trimmed.replace(/__(.*?)__/g, "<strong>$1</strong>");
        // Inline italics: *text* or _text_ -> em
        trimmed = trimmed.replace(/\*(.*?)\*/g, "<em>$1</em>");
        trimmed = trimmed.replace(/_(.*?)_/g, "<em>$1</em>");

        // Headers
        if (trimmed.startsWith("# ")) {
          const content = trimmed.substring(2).trim();
          if (isForWordDownload) {
            return `<h1 style="color: #0f172a; font-family: 'Calibri', 'Arial', sans-serif; font-size: 16pt; font-weight: bold; border-bottom: 2px solid #0d9488; padding-bottom: 4px; margin-top: 20px; margin-bottom: 8px;">${content}</h1>`;
          } else {
            return `<h1 class="text-sm font-extrabold text-slate-800 border-b-2 border-teal-500 pb-1 mt-6 mb-3 font-display">${content}</h1>`;
          }
        }
        if (trimmed.startsWith("## ")) {
          const content = trimmed.substring(3).trim();
          if (isForWordDownload) {
            return `<h2 style="color: #0d9488; font-family: 'Calibri', 'Arial', sans-serif; font-size: 13pt; font-weight: bold; margin-top: 16px; margin-bottom: 6px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 2px;">${content}</h2>`;
          } else {
            return `<h2 class="text-xs font-bold text-teal-800 border-b border-dashed border-slate-200 pb-1 mt-5 mb-2">${content}</h2>`;
          }
        }
        if (trimmed.startsWith("### ")) {
          const content = trimmed.substring(4).trim();
          if (isForWordDownload) {
            return `<h3 style="color: #334155; font-family: 'Calibri', 'Arial', sans-serif; font-size: 11pt; font-weight: bold; margin-top: 12px; margin-bottom: 4px;">${content}</h3>`;
          } else {
            return `<h3 class="text-[11px] font-bold text-slate-700 mt-4 mb-1.5">${content}</h3>`;
          }
        }
        
        // Unordered lists
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const items = trimmed
            .split("\n")
            .map(li => {
              const cleanedLi = li.replace(/^[-*]\s+/, "").trim();
              if (isForWordDownload) {
                return `<li style="margin-bottom: 3px; font-family: 'Calibri', sans-serif; font-size: 10.5pt; color: #334155;">${cleanedLi}</li>`;
              } else {
                return `<li class="relative pl-3.5 mb-1 text-[11px] text-slate-600 before:content-['•'] before:absolute before:left-0 before:text-teal-600 before:font-bold">${cleanedLi}</li>`;
              }
            })
            .join("");
          if (isForWordDownload) {
            return `<ul style="margin-left: 20px; margin-bottom: 8px;">${items}</ul>`;
          } else {
            return `<ul class="space-y-1 my-2">${items}</ul>`;
          }
        }
        
        // Ordered lists
        if (trimmed.match(/^\d+\.\s/)) {
          const items = trimmed
            .split("\n")
            .map(li => {
              const cleanLi = li.replace(/^\d+\.\s+/, "").trim();
              if (isForWordDownload) {
                return `<li style="margin-bottom: 3px; font-family: 'Calibri', sans-serif; font-size: 10.5pt; color: #334155;">${cleanLi}</li>`;
              } else {
                return `<li class="list-decimal list-inside ml-2 mb-1 text-[11px] text-slate-600">${cleanLi}</li>`;
              }
            })
            .join("");
          if (isForWordDownload) {
            return `<ol style="margin-left: 20px; margin-bottom: 8px;">${items}</ol>`;
          } else {
            return `<ol class="space-y-1 my-2 text-slate-600 font-sans list-decimal">${items}</ol>`;
          }
        }
        
        // Tables
        if (trimmed.includes("|")) {
          const rows = trimmed.split("\n").filter(r => r.trim() !== "" && !r.includes("---"));
          if (rows.length > 0) {
            const tableRows = rows.map((row, idx) => {
              const cols = row.split("|").map(col => col.trim()).filter((col, i, arr) => i > 0 && i < arr.length - 1);
              if (cols.length === 0) return "";
              const isHeader = idx === 0 || row.includes("###");
              const cellType = isHeader ? "th" : "td";
              
              if (isForWordDownload) {
                const bgStyle = isHeader ? "background-color: #f1f5f9; font-weight: bold; color: #0f172a; border: 1.5px solid #cbd5e1;" : "color: #334155; border: 1px solid #e2e8f0;";
                const cells = cols.map(c => `<${cellType} style="padding: 6px 8px; text-align: left; font-family: 'Calibri', sans-serif; font-size: 10pt; ${bgStyle}">${c}</${cellType}>`).join("");
                return `<tr>${cells}</tr>`;
              } else {
                const bgStyle = isHeader ? "bg-slate-100 font-bold text-slate-700 border-slate-300" : "text-slate-600 border-slate-200";
                const cells = cols.map(c => `<${cellType} class="border px-2.5 py-1.5 text-left text-[10px] leading-relaxed ${bgStyle}">${c}</${cellType}>`).join("");
                return `<tr class="hover:bg-slate-50 transition-colors">${cells}</tr>`;
              }
            }).filter(Boolean).join("");
            
            if (isForWordDownload) {
              return `<table style="width: 100%; border-collapse: collapse; margin-top: 12px; margin-bottom: 12px;">${tableRows}</table>`;
            } else {
              return `<div class="overflow-x-auto my-3 rounded-lg border border-slate-200/80 shadow-sm"><table class="w-full border-collapse bg-white">${tableRows}</table></div>`;
            }
          }
        }
        
        // Blockquotes
        if (trimmed.startsWith("> ")) {
          const quote = trimmed.substring(2).trim();
          if (isForWordDownload) {
            return `<div style="border-left: 3px solid #0d9488; background-color: #f0fdfa; padding: 10px; margin-bottom: 8px; font-family: 'Calibri', sans-serif; font-size: 10.5pt; font-style: italic; color: #0f172a;">${quote}</div>`;
          } else {
            return `<div class="border-l-4 border-teal-500 bg-teal-50/50 p-3 my-2 text-[11px] text-slate-650 italic font-sans leading-relaxed rounded-r-md">${quote}</div>`;
          }
        }
        
        // Standard Paragraph
        if (isForWordDownload) {
          return `<p style="font-family: 'Calibri', 'Arial', sans-serif; font-size: 11pt; color: #334155; line-height: 1.5; margin-bottom: 8px; text-align: justify;">${trimmed}</p>`;
        } else {
          return `<p class="font-sans text-[11.5px] leading-relaxed text-slate-600 mb-2.5 text-justify">${trimmed}</p>`;
        }
      })
      .filter(Boolean)
      .join("");
  };

  // Convert Markdown generated RPP into stylized doc/docx compliant format
  const downloadAsWord = async (title: string, markdownContent: string) => {
    let formattedHtml = "";
    let isJson = false;

    if (markdownContent && markdownContent.trim().startsWith("{")) {
      try {
        const data = JSON.parse(markdownContent);
        formattedHtml = generateOfficialRPP_HTML(data, true);
        isJson = true;
      } catch (err) {
        console.error("Failed to parse JSON in downloadAsWord", err);
      }
    }

    if (!isJson) {
      formattedHtml = `
        <table style="width:100%; border-bottom:3px double #0d9488; padding-bottom: 6px; margin-bottom: 20px;">
          <tr>
            <td style="text-align: center;">
              <div style="font-family:'Calibri',sans-serif; font-size: 18pt; font-weight: bold; color: #0f172a;">GURU-SIMPEL MODUL AJAR</div>
              <div style="font-family:'Calibri',sans-serif; font-size: 10pt; color: #0d9488; font-style: italic;">Kurikulum Pendekatan Deep Learning Terstandar</div>
            </td>
          </tr>
        </table>
        ${convertMarkdownToHtml(markdownContent, true)}
      `;
    }

    // Word format head templates
    const wordTemplate = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
        <title>${title}</title>
        <!--[if gte mso 9]>
        <xml>
          <w:WordDocument>
            <w:View>Print</w:View>
            <w:Zoom>100</w:Zoom>
            <w:DoNotOptimizeForBrowser/>
          </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          @page {
            size: 8.5in 11in;
            margin: 0.8in 0.8in 0.8in 0.8in;
          }
          body {
            font-family: 'Calibri', 'Arial', sans-serif;
            font-size: 11pt;
            line-height: 1.4;
            color: #000000;
          }
        </style>
      </head>
      <body>
        ${formattedHtml}
        <div style="margin-top: 35px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-family:'Calibri',sans-serif; font-size:8.5pt; color: #94a3b8; text-align:center;">
          Dokumen resmi disinkronkan via GURU-SIMPEL - Sistem Manajemen Pembelajaran Guru
        </div>
      </body>
      </html>
    `;

    try {
      const docxBlob = (await asBlob(wordTemplate)) as Blob;
      const url = URL.createObjectURL(docxBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_deep_learning.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (docxErr) {
      console.error("Error creating docx in downloadAsWord", docxErr);
      // fallback to msword blob if docx conversion fails
      const blob = new Blob(["\ufeff" + wordTemplate], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_deep_learning.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  // Convert JSON generated LKPD into stylized doc format
  const downloadLKPDAsWord = async (title: string, lkpdContentJson: string) => {
    if (!lkpdContentJson) return;
    let formattedHtml = "";
    try {
      const parsed = JSON.parse(lkpdContentJson);
      formattedHtml = generateOfficialLKPD_HTML(parsed, true);
    } catch (err) {
      console.error("Failed to parse JSON in downloadLKPDAsWord", err);
      formattedHtml = `<div>${lkpdContentJson}</div>`;
    }

    const wordTemplate = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
        <title>${title}</title>
        <!--[if gte mso 9]>
        <xml>
          <w:WordDocument>
            <w:View>Print</w:View>
            <w:Zoom>100</w:Zoom>
            <w:DoNotOptimizeForBrowser/>
          </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          @page {
            size: 8.5in 11in;
            margin: 0.8in 0.8in 0.8in 0.8in;
          }
          body {
            font-family: 'Calibri', 'Arial', sans-serif;
            font-size: 11pt;
            line-height: 1.4;
            color: #000000;
          }
        </style>
      </head>
      <body>
        <table style="width:100%; border-bottom:3px double #0d9488; padding-bottom: 6px; margin-bottom: 20px;">
          <tr>
            <td style="text-align: center;">
              <div style="font-family:'Calibri',sans-serif; font-size: 18pt; font-weight: bold; color: #0f172a;">GURU-SIMPEL LKPD</div>
              <div style="font-family:'Calibri',sans-serif; font-size: 10pt; color: #0d9488; font-style: italic;">Lembar Kerja Peserta Didik Terstandar Deep Learning</div>
            </td>
          </tr>
        </table>
        ${formattedHtml}
        <div style="margin-top: 35px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-family:'Calibri',sans-serif; font-size:8.5pt; color: #94a3b8; text-align:center;">
          Dokumen resmi disinkronkan via GURU-SIMPEL - Sistem Manajemen Pembelajaran Guru
        </div>
      </body>
      </html>
    `;

    try {
      const docxBlob = (await asBlob(wordTemplate)) as Blob;
      const url = URL.createObjectURL(docxBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_lkpd.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (docxErr) {
      console.error("Error creating docx in downloadLKPDAsWord", docxErr);
      const blob = new Blob(["\ufeff" + wordTemplate], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_lkpd.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const generateOfficialLKPD_HTML = (data: any, isForWord: boolean = false) => {
    if (!data) return "";

    const tableStyle = isForWord
      ? `width: 100%; border-collapse: collapse; border: 1.5px solid #000000; font-family: 'Calibri', 'Arial', sans-serif; font-size: 10pt; line-height: 1.35; color: #000000; margin-top: 15px; margin-bottom: 20px;`
      : `width: 100%; border-collapse: collapse; border: 1.5px solid #000000; font-size: 11px; line-height: 1.45; color: #1e293b;`;

    const sectionHeaderStyle = isForWord
      ? `border: 1.5px solid #000000; background-color: #cbd5e1; padding: 6px 8px; text-align: left; font-weight: bold; color: #000000; font-size: 10.5pt; text-transform: uppercase;`
      : `border: 1.5px solid #000000; background-color: #f1f5f9; padding: 8px; text-align: left; font-weight: bold; color: #0f172a; text-transform: uppercase;`;

    const labelStyle = isForWord
      ? `width: 25%; border: 1.5px solid #000000; font-weight: bold; font-family: 'Calibri', sans-serif; padding: 6px 8px; background-color: #f9fafb; vertical-align: middle; color: #000000; font-size: 10pt;`
      : `width: 25%; border: 1.5px solid #000000; font-weight: bold; padding: 8px; background-color: #f8fafc; color: #334155;`;

    const contentStyle = isForWord
      ? `border: 1.5px solid #000000; padding: 6px 8px; vertical-align: top; color: #000000; font-size: 10pt;`
      : `border: 1.5px solid #000000; padding: 8px; vertical-align: top; color: #334155;`;

    const listHtml = (list: string[]) => {
      if (!list || list.length === 0) return "-";
      return `<ol style="margin: 0; padding-left: 20px;">` + list.map(item => `<li style="margin-bottom: 4px;">${item}</li>`).join("") + `</ol>`;
    };

    const rubrikRows = () => {
      if (!data.rubrikPenilaian || data.rubrikPenilaian.length === 0) return `<tr><td colspan="4" style="${contentStyle}">Tidak ada data rubrik</td></tr>`;
      return data.rubrikPenilaian.map((r: any) => `
        <tr>
          <td style="${contentStyle} font-weight: bold;">${r.aspek || "-"}</td>
          <td style="${contentStyle}">${r.kriteriaSangatBaik || "-"}</td>
          <td style="${contentStyle}">${r.kriteriaCukup || "-"}</td>
          <td style="${contentStyle}">${r.kriteriaKurang || "-"}</td>
        </tr>
      `).join("");
    };

    const studentInfoTable = isForWord
      ? `
        <table style="width: 100%; border: 1.5px solid #000000; border-collapse: collapse; margin-top: 15px; margin-bottom: 15px;">
          <tr>
            <td style="width: 20%; border: 1.5px solid #000000; padding: 6px 8px; font-weight: bold; background-color: #f3f4f6;">KELOMPOK</td>
            <td style="width: 80%; border: 1.5px solid #000000; padding: 6px 8px;">............................................................</td>
          </tr>
          <tr>
            <td style="border: 1.5px solid #000000; padding: 6px 8px; font-weight: bold; background-color: #f3f4f6;">ANGGOTA</td>
            <td style="border: 1.5px solid #000000; padding: 6px 8px; line-height: 2;">
              1. ............................................................<br/>
              2. ............................................................<br/>
              3. ............................................................<br/>
              4. ............................................................
            </td>
          </tr>
        </table>
      `
      : `
        <div class="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3 my-4">
          <p class="text-xs font-bold text-slate-700">✍ Identitas Pengerjaan Kelompok:</p>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-[10px] font-bold text-slate-650 mb-1">Nama Kelompok</label>
              <input type="text" class="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white text-xs" readonly placeholder="Misal: Kelompok Newton (Dapat diisi setelah diunduh)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-650 mb-1">Anggota Kelas / Kelompok</label>
              <textarea class="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white text-xs min-h-[50px]" readonly placeholder="1. Ani&#10;2. Budi&#10;3. Cici (Dapat diisi setelah diunduh)"></textarea>
            </div>
          </div>
        </div>
      `;

    return `
      <div style="text-align: center; font-family: 'Calibri', 'Arial', sans-serif; margin-bottom: 20px;">
        <h2 style="font-size: 14pt; font-weight: bold; color: #000000; margin: 0 0 12px 0; text-align: center;">LEMBAR KERJA PESERTA DIDIK (LKPD)</h2>
        <div style="font-size: 11pt; font-weight: bold; color: #0d9488; margin-top: -8px; margin-bottom: 12px; text-align: center;">${data.judul || "Pedoman Aktivitas Belajar Deep Learning"}</div>
        
        <table style="width: 100%; border: none; font-size: 9.5pt; text-align: left; font-family: 'Calibri', sans-serif; line-height: 1.35; margin: 0 auto; border-collapse: collapse;">
          <tr>
            <td style="width: 150px; font-weight: bold; padding: 1px 0;">SATUAN PENDIDIKAN</td>
            <td style="width: 15px; padding: 1px 0;">:</td>
            <td style="padding: 1px 0; font-weight: bold;">${data.infoUmum?.sekolah || "SMK YPT 2 Purbalingga"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">MATA PELAJARAN</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.infoUmum?.mataPelajaran || "-"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">KELAS / SEMESTER</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.infoUmum?.kelasSemester || "-"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">MATERI / TOPIK</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.infoUmum?.materi || "-"}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 1px 0;">ALOKASI WAKTU</td>
            <td style="padding: 1px 0;">:</td>
            <td style="padding: 1px 0;">${data.infoUmum?.alokasiWaktu || "-"}</td>
          </tr>
        </table>
      </div>

      ${studentInfoTable}

      <table style="${tableStyle}">
        <!-- PETUNJUK & TUJUAN -->
        <tr>
          <td colspan="2" style="${sectionHeaderStyle}">A. PETUNJUK & TUJUAN PEMBELAJARAN</td>
        </tr>
        <tr>
          <td style="${labelStyle}">Petunjuk Belajar</td>
          <td style="${contentStyle}">${listHtml(data.petunjuk)}</td>
        </tr>
        <tr>
          <td style="${labelStyle}">Tujuan Aktivitas</td>
          <td style="${contentStyle}">${listHtml(data.tujuan)}</td>
        </tr>

        <!-- REFERENSI RINGKAS -->
        <tr>
          <td colspan="2" style="${sectionHeaderStyle}">B. MATERIAL & RINGKASAN KONSEP</td>
        </tr>
        <tr>
          <td style="${labelStyle}">Ringkasan Konsep</td>
          <td style="${contentStyle} text-align: justify; line-height: 1.4;">${data.materiRingkas || "-"}</td>
        </tr>

        <!-- AKTIVITAS BELAJAR (DEEP LEARNING) -->
        <tr>
          <td colspan="2" style="${sectionHeaderStyle}">C. AKTIVITAS BELAJAR SISWA (PENDEKATAN DEEP LEARNING)</td>
        </tr>
        <tr>
          <td style="${labelStyle} background-color: #f0fdfa;">Tugas 1: MEMAHAMI<br/><small style="font-weight: normal; color: #64748b;">(Eksplorasi & Nalar Kritis)</small></td>
          <td style="${contentStyle}">
            <div style="font-weight: bold; margin-bottom: 8px; color: #0d9488;">Skenario Eksploratif:</div>
            <p style="margin-bottom: 12px; text-align: justify;">${data.tugasMemahami?.skenario || "-"}</p>
            <div style="font-weight: bold; margin-bottom: 6px; color: #0f172a;">Diskusikan Pertanyaan Berpikir Tingkat Tinggi Berikut Bersama Kelompok:</div>
            ${listHtml(data.tugasMemahami?.listPertanyaan)}
          </td>
        </tr>
        <tr>
          <td style="${labelStyle} background-color: #f0fdfa;">Tugas 2: MENGAPLIKASI<br/><small style="font-weight: normal; color: #64748b;">(Tantangan Masalah Nyata)</small></td>
          <td style="${contentStyle}">
            <div style="font-weight: bold; margin-bottom: 8px; color: #0d9488;">Instruksi Kegiatan Praktik:</div>
            <p style="margin-bottom: 12px; text-align: justify;">${data.tugasMengaplikasi?.instruksiPraktek || "-"}</p>
            <div style="font-weight: bold; margin-bottom: 6px; color: #0f172a;">Tantangan Realistis / Skenario Industri:</div>
            <p style="text-align: justify;">${data.tugasMengaplikasi?.tantanganDuniaNyata || "-"}</p>
          </td>
        </tr>
        <tr>
          <td style="${labelStyle} background-color: #f0fdfa;">Tugas 3: MEREFLEKSI<br/><small style="font-weight: normal; color: #64748b;">(Refleksi Batin & Penarikan Makna)</small></td>
          <td style="${contentStyle}">
            <div style="font-weight: bold; margin-bottom: 8px; color: #0d9488;">Refleksi Pembelajaran Bermakna:</div>
            ${listHtml(data.tugasMerefleksi?.pertanyaanRefleksi)}
            <div style="font-weight: bold; margin-top: 12px; margin-bottom: 6px; color: #0f172a;">Intisari / Simpulan Konseptual Mandiri:</div>
            <p style="font-style: italic; color: #475569;">${data.tugasMerefleksi?.intisari || "-"}</p>
          </td>
        </tr>
      </table>

      <div style="page-break-before: always; clear: both; mso-break-type: section-break;"></div>

      <!-- D. REPORT SHEET -->
      ${(() => {
        const reportsheetRows = () => {
          if (!data.reportsheet || !data.reportsheet.tabelBaris || data.reportsheet.tabelBaris.length === 0) {
            return `<tr><td colspan="2" style="${contentStyle}">Laporan tugas sedang diselaraskan...</td></tr>`;
          }
          return data.reportsheet.tabelBaris.map((b: any, index: number) => {
            const heightVal = isForWord ? "110px" : "75px";
            return `
              <tr>
                <td style="${contentStyle} font-weight: bold; width: 35%; background-color: #f8fafc;">
                  <div style="font-size: 10pt; color: #1e293b; margin-bottom: 2px;"><strong>${b.aktivitas || `Aktivitas ${index + 1}`}</strong></div>
                  <div style="font-weight: normal; font-size: 8.5pt; color: #475569; line-height: 1.35; margin-top: 4px;">
                    <strong>Indikator Pencapaian:</strong><br/>
                    ${b.indikatorPencapaian || "-"}
                  </div>
                </td>
                <td style="${contentStyle}">
                  <div style="font-size: 8.5pt; color: #64748b; margin-bottom: 6px; font-style: italic;">
                    Kolom Pengisian Jawaban/Hasil Kerja Siswa (${b.kolomInputSiswa || "Laporan Kerja"}):
                  </div>
                  ${isForWord 
                    ? `<div style="height: ${heightVal}; border: 1.5px dashed #94a3b8; background-color: #fafbfc; margin-top: 5px;"></div>`
                    : `<textarea class="w-full min-h-[80px] p-2 text-[11px] border border-dashed border-indigo-200 rounded-lg bg-indigo-50/20 text-indigo-950 focus:outline-none" placeholder="[Siswa/Kelompok menuliskan hasil laporan pengerjaan ${b.kolomInputSiswa?.toLowerCase()} di sini setelah diunduh atau dicetak]" readonly></textarea>`
                  }
                </td>
              </tr>
            `;
          }).join("");
        };

        return `
          <div style="font-family: 'Calibri', 'Arial', sans-serif; margin-top: 20px;">
            <h3 style="font-size: 11pt; font-weight: bold; color: #000000; margin: 15px 0 8px 0; text-transform: uppercase;">D. REPORT SHEET / LEMBAR LAPORAN KERJA PESERTA DIDIK</h3>
            <p style="font-size: 9pt; color: #475569; margin-bottom: 12px; font-style: italic; line-height: 1.35;">
              <strong>Petunjuk Laporan:</strong> ${data.reportsheet?.instruksi || "Silakan catat hasil analisis, investigasi lapangan, serta refleksi batin Anda pada kolom yang disediakan di bawah ini secara mendalam."}
            </p>
            <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000000; font-family: 'Calibri', sans-serif; font-size: 9.5pt; line-height: 1.35; margin-bottom: 25px;">
              <thead>
                <tr style="background-color: #cbd5e1; font-weight: bold;">
                  <th style="border: 1.5px solid #000000; padding: 6px 8px; text-align: left; width: 35%;">Aktivitas Pembelajaran & Sasaran Capaian</th>
                  <th style="border: 1.5px solid #000000; padding: 6px 8px; text-align: left; width: 65%;">Ruang Laporan / Lembar Jawaban Siswa</th>
                </tr>
              </thead>
              <tbody>
                ${reportsheetRows()}
              </tbody>
            </table>
          </div>
        `;
      })()}

      <div style="page-break-before: always; clear: both; mso-break-type: section-break;"></div>

      <!-- E. RUBRIK -->
      <div style="font-family: 'Calibri', 'Arial', sans-serif; margin-top: 20px;">
        <h3 style="font-size: 11pt; font-weight: bold; color: #000000; margin: 15px 0 8px 0; text-transform: uppercase;">E. RUBRIK EVALUASI AKTIVITAS DEEP LEARNING (MANDIRI & GURU)</h3>
        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000000; font-family: 'Calibri', sans-serif; font-size: 9.5pt; line-height: 1.3; margin-bottom: 25px;">
          <thead>
            <tr style="background-color: #cbd5e1; font-weight: bold; text-align: center;">
              <th style="border: 1.5px solid #000000; padding: 6px; width: 25%;">Aspek Evaluasi</th>
              <th style="border: 1.5px solid #000000; padding: 6px; width: 25%; color: #16a34a;">Sangat Baik (3)</th>
              <th style="border: 1.5px solid #000000; padding: 6px; width: 25%; color: #ca8a04;">Cukup Baik (2)</th>
              <th style="border: 1.5px solid #000000; padding: 6px; width: 25%; color: #dc2626;">Perlu Bimbingan (1)</th>
            </tr>
          </thead>
          <tbody>
            ${rubrikRows()}
          </tbody>
        </table>
      </div>

      <!-- SIGNATURE SECTION FOR LKPD -->
      ${(() => {
        return isForWord
          ? `
            <table style="width: 100%; border: none; margin-top: 40px; font-family: 'Calibri', sans-serif; font-size: 10pt; line-height: 1.4;">
              <tr>
                <td style="width: 50%; padding: 4px; vertical-align: top; text-align: left;">
                  Mengetahui,<br/>
                  Kepala Sekolah<br/><br/><br/><br/><br/>
                  <strong>......................................................</strong><br/>
                  NIP. ...............................................
                </td>
                <td style="width: 50%; padding: 4px; vertical-align: top; text-align: right;">
                  Purbalingga, ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}<br/>
                  Guru Mata Pelajaran<br/><br/><br/><br/><br/>
                  <strong>${data.infoUmum?.guruPenyusun || "Rubi Hartanto, S.T."}</strong><br/>
                  NIP/NUPTK. ....................................
                </td>
              </tr>
            </table>
          `
          : `
            <div class="mt-8 border-t border-slate-200 pt-6">
              <div class="grid grid-cols-2 gap-8 text-xs font-medium text-slate-705">
                <div class="text-left space-y-1">
                  <p class="text-slate-400 font-normal">Mengetahui,</p>
                  <p class="font-bold text-slate-800">Kepala Sekolah</p>
                  <div class="h-14 font-normal"></div>
                  <p class="font-bold text-slate-800 underline">......................................................</p>
                  <p class="text-[10px] text-slate-400">NIP. ...............................................</p>
                </div>
                <div class="text-right space-y-1">
                  <p class="text-slate-400 font-normal">Purbalingga, ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</p>
                  <p class="font-bold text-slate-800">Guru Mata Pelajaran</p>
                  <div class="h-14 font-normal"></div>
                  <p class="font-bold text-slate-800 underline">${data.infoUmum?.guruPenyusun || "Rubi Hartanto, S.T."}</p>
                  <p class="text-[10px] text-slate-400">NIP/NUPTK. ....................................</p>
                </div>
              </div>
            </div>
          `;
      })()}
    `;
  };

  const handleGenerateLKPD = async () => {
    if (!generatedRPP) {
      alert("Buat RPP/Modul Ajar terlebih dahulu sebelum membuat LKPD!");
      return;
    }
    setGeneratingLKPD(true);
    setGeneratedLKPD("");
    try {
      const response = await fetch("/api/gemini/generate-lkpd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rppContent: generatedRPP })
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setGeneratedLKPD(data.result);
      setPreviewMode("lkpd");
    } catch (err: any) {
      console.error(err);
      setCustomAlert({
        title: "Gagal Mengenerate LKPD",
        message: err.message,
        type: "error"
      });
    } finally {
      setGeneratingLKPD(false);
    }
  };

  // Generate CP to TP/IPK Matrix & ATP using Gemini APi
  const handleGenerateCPMatrix = async () => {
    setMatrixLoading(true);
    setMatrixData(null);
    try {
      const response = await fetch("/api/gemini/generate-cp-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdfData: uploadedPdfBase64 || null,
          pdfMimeType: uploadedPdfMimeType || null,
          subjectName: cpSubject || rppSubject || selectedClass || "Produktif RPL",
          kelas: cpClass || rppClass || selectedClass || "X",
          semesterOption: cpSemesterOption,
          textContext: cpExtraText
        })
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setMatrixData(data.result);
    } catch (err: any) {
      console.error(err);
      setCustomAlert({
        title: "Gagal Membedah Capaian Pembelajaran (CP) SMK",
        message: err.message,
        type: "error"
      });
    } finally {
      setMatrixLoading(false);
    }
  };

  // Convert generated CP Matrix to professional Word Document matching the exact screenshot layout
  const downloadMatrixAsWord = async () => {
    if (!matrixData || !matrixData.matriks) {
      alert("Belum ada data matriks yang di-generate!");
      return;
    }

    const title = `CP_${matrixData.mataPelajaran || cpSubject || "Mata_Pelajaran"}`;
    let tablesHtml = "";
    let globalIdxCount = 0;

    matrixData.matriks.forEach((mItem: any) => {
      let rowsHtml = "";
      
      mItem.tujuanPembelajaran?.forEach((tpItem: any) => {
        globalIdxCount++;
        const currentRowNumber = globalIdxCount;

        // Clean numbering of IPK items with the current continuous row number prefix
        const ipksListHtml = tpItem.ipk && Array.isArray(tpItem.ipk)
          ? tpItem.ipk.map((ipkStr: string, ipkIdx: number) => {
              const cleanText = ipkStr ? ipkStr.replace(/^\d+\.\d+\s*/, "") : "";
              return `<div style="margin-bottom: 4px; line-height: 1.35; font-family:'Arial','Calibri',sans-serif; font-size: 10pt;"><strong>${currentRowNumber}.${ipkIdx + 1}</strong> ${cleanText}</div>`;
            }).join("")
          : "";

        const cleanCpForThisRow = (tpItem.cp || mItem.cp || "").trim();
        const cleanMateri = (tpItem.materi || "").trim();
        const cleanTp = (tpItem.tp || "").trim();

        rowsHtml += `
          <tr style="page-break-inside: avoid;">
            <td style="border: 1px solid #7f7f7f; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; text-align: center; width: 40px;">
              ${currentRowNumber}
            </td>
            <td style="border: 1px solid #7f7f7f; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 230px; text-align: left; line-height: 1.4;">
              ${cleanCpForThisRow}
            </td>
            <td style="border: 1px solid #7f7f7f; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 150px; text-align: left; line-height: 1.4;">
              ${cleanMateri}
            </td>
            <td style="border: 1px solid #7f7f7f; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 220px; text-align: left; line-height: 1.4;">
              ${cleanTp}
            </td>
            <td style="border: 1px solid #7f7f7f; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 260px; text-align: left; line-height: 1.4;">
              ${ipksListHtml}
            </td>
          </tr>
        `;
      });

      tablesHtml += `
        <div style="margin-bottom: 30px; page-break-after: auto;">
          <div style="text-align: center; font-family: 'Arial','Calibri',sans-serif; margin-bottom: 18px;">
            <div style="font-size: 14pt; font-weight: bold; margin-bottom: 4px; text-transform: uppercase; color: #000000; letter-spacing: 0.5px;">Capaian Pembelajaran (CP)</div>
            <div style="font-size: 11pt; font-weight: bold; margin-bottom: 4px; color: #000000;">Elemen: ${mItem.elemen}</div>
            <div style="font-size: 10.5pt; font-weight: bold; color: #000000;">Fase ${cpFase || matrixData?.fase || "F"} (Kelas ${cpClass || matrixData?.tingkatKelas || "XI-XII"} SMK)</div>
          </div>

          <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000000; margin-bottom: 30px;">
            <thead>
              <tr style="background-color: #3071a9; color: #ffffff;">
                <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 40px;">No</th>
                <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 230px;">Capaian Pembelajaran<br/>(CP)</th>
                <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 150px;">Materi</th>
                <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 220px;">Tujuan Pembelajaran (TP)</th>
                <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 260px;">Indikator Pencapaian Kompetensi (IPK)</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
        <br style="page-break-before: always; clear: both;" />
      `;
    });

    const wordTemplate = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
        <title>${title}</title>
        <!--[if gte mso 9]>
        <xml>
          <w:WordDocument>
            <w:View>Print</w:View>
            <w:Zoom>100</w:Zoom>
            <w:DoNotOptimizeForBrowser/>
          </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          @page {
            size: 11in 8.5in;
            margin: 0.6in 0.6in 0.6in 0.6in;
          }
          body {
            font-family: 'Calibri', 'Arial', sans-serif;
            font-size: 10.5pt;
            line-height: 1.3;
            color: #000000;
          }
        </style>
      </head>
      <body>
        <div style="text-align: center; font-family: 'Arial','Calibri',sans-serif; margin-bottom: 24px;">
          <div style="font-size: 16pt; font-weight: bold; margin-bottom: 4px; text-transform: uppercase; color: #000000; letter-spacing: 0.5px;">CAPAIAN PEMBELAJARAN (CP)</div>
          <div style="font-size: 12pt; font-weight: bold; margin-bottom: 4px; color: #000000;">${matrixData.mataPelajaran || cpSubject || "Mata Pelajaran"} | Fase ${cpFase || matrixData?.fase || "F"}</div>
          <div style="font-size: 10.5pt; font-weight: bold; color: #000000; margin-bottom: 12px;">Kelas ${cpClass || matrixData.tingkatKelas || "XI / XII"} SMK | Tahun Pelajaran: 2026/2027</div>
        </div>

        <table style="width: 100%; border: none; font-size: 11pt; text-align: left; font-family: 'Arial', 'Calibri', sans-serif; line-height: 1.5; margin-bottom: 24px; border-collapse: collapse;">
          <tr>
            <td style="width: 160px; font-weight: bold; padding: 4px 0; color: #000000; vertical-align: top;">SATUAN PENDIDIKAN</td>
            <td style="width: 20px; padding: 4px 0; color: #000000; font-weight: bold; vertical-align: top; text-align: center;">:</td>
            <td style="padding: 4px 0; font-weight: bold; color: #000000; vertical-align: top;">${cpSchoolName}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 4px 0; color: #000000; vertical-align: top;">NAMA GURU</td>
            <td style="padding: 4px 0; color: #000000; font-weight: bold; vertical-align: top; text-align: center;">:</td>
            <td style="padding: 4px 0; color: #000000; vertical-align: top;">${teacherName}</td>
          </tr>
        </table>

        ${tablesHtml}
        <div style="margin-top: 35px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-family:'Calibri',sans-serif; font-size:8.5pt; color: #94a3b8; text-align:center;">
          Dokumen Capaian Pembelajaran (CP) disinkronkan otomatis via GURU-SIMPEL - Sistem Manajemen Pembelajaran Guru
        </div>
      </body>
      </html>
    `;

    try {
      const docxBlob = (await asBlob(wordTemplate)) as Blob;
      const url = URL.createObjectURL(docxBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_capaian_pembelajaran_cp.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (docxErr) {
      console.error("Error creating docx in downloadMatrixAsWord", docxErr);
      const blob = new Blob(["\ufeff" + wordTemplate], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_capaian_pembelajaran_cp.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  // Convert generated CP & TP data to professional Alur Tujuan Pembelajaran (ATP) Word Document mirroring PDF screenshot
  const downloadAtpAsWord = async () => {
    if (!matrixData || !matrixData.matriks) {
      alert("Belum ada data ATP yang di-generate!");
      return;
    }

    const title = `ATP_${matrixData.mataPelajaran || cpSubject || "Mata_Pelajaran"}`;
    let rowsHtml = "";
    let globalNo = 0;

    matrixData.matriks.forEach((mItem: any) => {
      mItem.tujuanPembelajaran?.forEach((tpItem: any) => {
        globalNo++;
        const currentRowNumber = globalNo;

        // Clean numbering of IPK items with the current continuous row number prefix
        const ipksListHtml = tpItem.ipk && Array.isArray(tpItem.ipk)
          ? tpItem.ipk.map((ipkStr: string, ipkIdx: number) => {
              const cleanText = ipkStr ? ipkStr.replace(/^\d+\.\d+\s*/, "") : "";
              return `<div style="margin-bottom: 5px; line-height: 1.35; font-family:'Arial','Calibri',sans-serif; font-size: 10pt;"><strong>${currentRowNumber}.${ipkIdx + 1}</strong> ${cleanText}</div>`;
            }).join("")
          : "";

        const cleanMateri = (tpItem.materi || "").trim();
        const cleanTp = (tpItem.tp || "").trim();
        const rowKelas = (tpItem.kelas || cpClass || "XI").trim();
        
        let rowSemester = "1";
        if (tpItem.semester) {
          if (tpItem.semester.toLowerCase() === "ganjil") rowSemester = "1";
          else if (tpItem.semester.toLowerCase() === "genap") rowSemester = "2";
          else rowSemester = tpItem.semester;
        }

        rowsHtml += `
          <tr style="page-break-inside: avoid;">
            <td style="border: 1px solid #000000; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; text-align: center; width: 40px;">
              ${currentRowNumber}
            </td>
            <td style="border: 1px solid #000000; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; text-align: center; width: 60px; font-weight: bold;">
              ${rowKelas}
            </td>
            <td style="border: 1px solid #000000; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; text-align: center; width: 60px;">
              ${rowSemester}
            </td>
            <td style="border: 1px solid #000000; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 180px; text-align: left; line-height: 1.4;">
              ${cleanMateri}
            </td>
            <td style="border: 1px solid #000000; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 220px; text-align: left; line-height: 1.4;">
              ${cleanTp}
            </td>
            <td style="border: 1px solid #000000; padding: 10px; font-size: 10pt; vertical-align: top; font-family:'Arial','Calibri',sans-serif; width: 260px; text-align: left; line-height: 1.4;">
              ${ipksListHtml}
            </td>
          </tr>
        `;
      });
    });

    const wordTemplate = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
        <title>${title}</title>
        <!--[if gte mso 9]>
        <xml>
          <w:WordDocument>
            <w:View>Print</w:View>
            <w:Zoom>100</w:Zoom>
            <w:DoNotOptimizeForBrowser/>
          </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          @page {
            size: 11in 8.5in;
            margin: 0.6in 0.6in 0.6in 0.6in;
          }
          body {
            font-family: 'Calibri', 'Arial', sans-serif;
            font-size: 10.5pt;
            line-height: 1.3;
            color: #000000;
          }
        </style>
      </head>
      <body>
        <div style="text-align: center; font-family: 'Arial','Calibri',sans-serif; margin-bottom: 24px;">
          <div style="font-size: 16pt; font-weight: bold; margin-bottom: 4px; text-transform: uppercase; color: #000000; letter-spacing: 0.5px;">ALUR TUJUAN PEMBELAJARAN (ATP)</div>
          <div style="font-size: 12pt; font-weight: bold; margin-bottom: 4px; color: #000000;">${matrixData.mataPelajaran || cpSubject || "Mata Pelajaran"} | Fase ${cpFase || matrixData?.fase || "F"}</div>
          <div style="font-size: 10.5pt; font-weight: bold; color: #000000; margin-bottom: 12px;">Kelas ${cpClass || matrixData.tingkatKelas || "XI / XII"} SMK | Tahun Pelajaran: 2026/2027</div>
        </div>

        <table style="width: 100%; border: none; font-size: 11pt; text-align: left; font-family: 'Arial', 'Calibri', sans-serif; line-height: 1.5; margin-bottom: 24px; border-collapse: collapse;">
          <tr>
            <td style="width: 160px; font-weight: bold; padding: 4px 0; color: #000000; vertical-align: top;">SATUAN PENDIDIKAN</td>
            <td style="width: 20px; padding: 4px 0; color: #000000; font-weight: bold; vertical-align: top; text-align: center;">:</td>
            <td style="padding: 4px 0; font-weight: bold; color: #000000; vertical-align: top;">${cpSchoolName}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; padding: 4px 0; color: #000000; vertical-align: top;">NAMA GURU</td>
            <td style="padding: 4px 0; color: #000000; font-weight: bold; vertical-align: top; text-align: center;">:</td>
            <td style="padding: 4px 0; color: #000000; vertical-align: top;">${teacherName}</td>
          </tr>
        </table>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000000; margin-bottom: 30px;">
          <thead>
            <tr style="background-color: #3071a9; color: #ffffff;">
              <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10.5pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 40px;">No</th>
              <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10.5pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 60px;">Kelas</th>
              <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10.5pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 60px;">Semester</th>
              <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10.5pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 180px;">Lingkup Materi</th>
              <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10.5pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 220px;">Tujuan Pembelajaran (TP)</th>
              <th style="border: 1.5px solid #000000; padding: 10px; font-size: 10.5pt; font-weight: bold; text-align: center; font-family:'Arial','Calibri',sans-serif; background-color: #3071a9; color: #ffffff; width: 260px;">Indikator Pencapaian Kompetensi (IPK)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div style="margin-top: 35px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-family:'Calibri',sans-serif; font-size:8.5pt; color: #94a3b8; text-align:center;">
          Dokumen Alur Tujuan Pembelajaran (ATP) disinkronkan otomatis via GURU-SIMPEL - Sistem Manajemen Pembelajaran Guru
        </div>
      </body>
      </html>
    `;

    try {
      const docxBlob = (await asBlob(wordTemplate)) as Blob;
      const url = URL.createObjectURL(docxBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_alur_tujuan_pembelajaran_atp.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (docxErr) {
      console.error("Error creating docx in downloadAtpAsWord", docxErr);
      const blob = new Blob(["\ufeff" + wordTemplate], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_alur_tujuan_pembelajaran_atp.docx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  // Push the generated ATP objectives into the Program Tahunan/Semester list
  const handlePushToProta = () => {
    if (!matrixData || !matrixData.matriks) {
      alert("Belum ada data matriks ATP yang di-generate!");
      return;
    }

    const tpsToPush: any[] = [];
    matrixData.matriks.forEach((m: any) => {
      if (m.tujuanPembelajaran && Array.isArray(m.tujuanPembelajaran)) {
        m.tujuanPembelajaran.forEach((tpObj: any) => {
          tpsToPush.push({
            kompetensi: `[${m.elemen}] ${tpObj.tp}`,
            jp: parseInt(tpObj.jp) || 12,
            semester: tpObj.semester || "Ganjil"
          });
        });
      }
    });

    if (tpsToPush.length === 0) {
      alert("Tidak ditemukan butir Alur Tujuan Pembelajaran (ATP) untuk disinkronkan.");
      return;
    }

    setProtaList(prev => [...prev, ...tpsToPush]);
    alert(`Berhasil menyinkronkan ${tpsToPush.length} butir ATP kompetensi ke sistem Program Tahunan (PROTA) & Program Semester (PROSEM)!`);
  };

  // State updater function for tweaking recommended ATP parameters (JP, semester, weeks) before pushing
  const updateTpField = (elemenIdx: number, tpIdx: number, field: string, value: any) => {
    if (!matrixData || !matrixData.matriks) return;
    setMatrixData((prev: any) => {
      if (!prev || !prev.matriks) return prev;
      return {
        ...prev,
        matriks: prev.matriks.map((el: any, elI: number) => {
          if (elI !== elemenIdx) return el;
          return {
            ...el,
            tujuanPembelajaran: el.tujuanPembelajaran.map((tpO: any, tpI: number) => {
              if (tpI !== tpIdx) return tpO;
              return { ...tpO, [field]: value };
            })
          };
        })
      };
    });
  };

  // Helper string trimmer
  const trim = (str: string) => str.trim();

  // 2. Generate RPP using Server proxy to Gemini
  const handleGenerateRPP = async () => {
    if (!rppTopic.trim()) {
      alert("Masukkan topik pembelajaran terlebih dahulu!");
      return;
    }
    setLoading(true);
    setGeneratedRPP("");
    setGeneratedLKPD("");
    setPreviewMode("rpp");
    try {
      const response = await fetch("/api/gemini/generate-rpp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: rppClass || selectedClass || "Semua Kelas",
          subject: rppSubject || "Fisika",
          topik: rppTopic,
          tambahan: rppAdditional,
          templateStructure: uploadedTemplateContent || null
        })
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setGeneratedRPP(data.result);
    } catch (err: any) {
      console.error(err);
      setCustomAlert({
        title: "Gagal Mengenerate RPP / Modul Ajar",
        message: err.message,
        type: "error"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRPP = async () => {
    if (!generatedRPP) return;
    try {
      const rppId = `rpp_${Date.now()}`;
      await setDoc(doc(db, "rpp_mods", rppId), {
        teacherId: teacherId,
        title: `RPP ${selectedClass} - ${rppTopic || "Topik Gen"}`,
        content: generatedRPP,
        createdAt: new Date().toISOString()
      });
      alert("RPP berhasil disimpan ke database!");
      setGeneratedRPP("");
      setRppTopic("");
      setRppAdditional("");
    } catch (err) {
      alert("Gagal menyimpan RPP.");
    }
  };

  // 3. Generate Multiple Choice questions using Server-side Gemini AI JSON schema
  const handleGenerateSoal = async () => {
    if (!soalTopic.trim()) {
      alert("Masukkan topik bank soal terlebih dahulu!");
      return;
    }
    setLoading(true);
    setGeneratedQuestions([]);
    try {
      const response = await fetch("/api/gemini/generate-soal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelas: selectedClass,
          subject: "Fisika",
          topik: soalTopic,
          jumlah: soalCount
        })
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setGeneratedQuestions(data.questions);
    } catch (err: any) {
      console.error(err);
      setCustomAlert({
        title: "Gagal Mendesain Bank Soal AI",
        message: err.message,
        type: "error"
      });
    } finally {
      setLoading(false);
    }
  };

  // Simulated drag-and-drop import document questions
  const handleImportDocSimulate = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFeedback(`Membaca file "${file.name}"...`);
    setTimeout(() => {
      // Simulate successful parsing of Word/PDF questions
      const mockQuestions: Question[] = [
        {
          question: `[Imported dari ${file.name}] Gaya gravitasi benda dipengaruhi oleh massa kedua benda dan kuadrat...`,
          optionA: "Kecepatan orbit",
          optionB: "Jarak antara pusat kedua benda",
          optionC: "Suara gema atmosfer",
          optionD: "Perbedaan tekanan udara",
          answer: "B"
        },
        {
          question: `[Imported] Dua buah muatan listrik berjarak r akan menimbulkan gaya tarik menarik coulomb sebesar...`,
          optionA: "F = k . q1 . q2 / r^2",
          optionB: "F = k . q1 . q2 / r",
          optionC: "F = m . a",
          optionD: "F = p . v^2",
          answer: "A"
        }
      ];
      setGeneratedQuestions(mockQuestions);
      setImportFeedback(`Sukses mengekstrak 2 Soal Pilihan Ganda dari file ${file.name}!`);
    }, 1500);
  };

  const handleSaveBankSoal = async () => {
    if (generatedQuestions.length === 0) return;
    try {
      const bankId = `bank_${Date.now()}`;
      await setDoc(doc(db, "question_bank", bankId), {
        teacherId: teacherId,
        subject: "Fisika",
        questions: generatedQuestions,
        createdAt: new Date().toISOString()
      });
      alert("Bank Soal berhasil disimpan ke database guru!");
      setGeneratedQuestions([]);
      setSoalTopic("");
    } catch (err) {
      alert("Gagal menyimpan bank soal.");
    }
  };

  // 4. Input or update grades matrix for selected class
  const handleUpdateGrade = async (studentId: string, studentName: string, field: string, index: number, value: number) => {
    // Generate doc ID
    const gradeId = `${studentId}_Fisika`;
    const existing = grades.find(g => g.id === gradeId);

    const updatedHarian = existing ? [...(existing.harian || [])] : [0, 0, 0];
    const updatedMingguan = existing ? [...(existing.mingguan || [])] : [0, 0];
    let updatedUts = existing ? existing.uts : 0;
    let updatedUas = existing ? existing.uas : 0;

    if (field === "harian") {
      updatedHarian[index] = value;
    } else if (field === "mingguan") {
      updatedMingguan[index] = value;
    } else if (field === "uts") {
      updatedUts = value;
    } else if (field === "uas") {
      updatedUas = value;
    }

    try {
      await setDoc(doc(db, "grades", gradeId), {
        id: gradeId,
        studentId: studentId,
        studentName: studentName,
        subject: "Fisika", // Mocking physics
        harian: updatedHarian,
        mingguan: updatedMingguan,
        uts: updatedUts,
        uas: updatedUas,
        updatedAt: new Date().toISOString()
      });

      // Notify parent about grade updates
      await triggerNotification(
        `Pembaharuan Nilai Fisika: ${studentName}`,
        `Nilai Akademik Fisika untuk ${studentName} diperbarui oleh Guru ${teacherName}.`,
        "grade_update",
        studentId
      );
    } catch (err) {
      console.error(err);
    }
  };

  // 5. Recharts Analytics Helpers
  const prepareChartData = () => {
    return students.map(st => {
      const gd = grades.find(g => g.studentId === st.id && g.subject === "Fisika");
      const harianAvg = gd && gd.harian && gd.harian.length > 0 ? (gd.harian.reduce((a, b) => a + b, 0) / gd.harian.length) : 0;
      const mingguanAvg = gd && gd.mingguan && gd.mingguan.length > 0 ? (gd.mingguan.reduce((a, b) => a + b, 0) / gd.mingguan.length) : 0;
      const uts = gd ? gd.uts : 0;
      const uas = gd ? gd.uas : 0;

      // Final score formula: 30% Harian, 20% Mingguan, 25% UTS, 25% UAS
      const finalScore = Math.round((harianAvg * 0.3) + (mingguanAvg * 0.2) + (uts * 0.25) + (uas * 0.25));

      return {
        name: st.nama,
        r_harian: Math.round(harianAvg),
        uts: uts,
        uas: uas,
        nilai_akhir: finalScore
      };
    });
  };

  // 6. Export Grades matrix directly to clean Downloadable .xlsx spreadsheet
  const handleExportGradesToExcel = () => {
    const dataToExport = students.map((st, idx) => {
      const gd = grades.find(g => g.studentId === st.id && g.subject === "Fisika");
      const h1 = gd?.harian?.[0] || 0;
      const h2 = gd?.harian?.[1] || 0;
      const h3 = gd?.harian?.[2] || 0;
      const m1 = gd?.mingguan?.[0] || 0;
      const m2 = gd?.mingguan?.[1] || 0;
      const uts = gd?.uts || 0;
      const uas = gd?.uas || 0;
      
      const harianAvg = (h1 + h2 + h3) / 3;
      const mingguanAvg = (m1 + m2) / 2;
      const finalScore = Math.round((harianAvg * 0.3) + (mingguanAvg * 0.2) + (uts * 0.25) + (uas * 0.25));

      return {
        "No": idx + 1,
        "Nama Siswa": st.nama,
        "NIS": st.nis,
        "Kelas": st.kelas,
        "Jurusan": st.jurusan,
        "Harian 1": h1,
        "Harian 2": h2,
        "Harian 3": h3,
        "Mingguan 1": m1,
        "Mingguan 2": m2,
        "UTS": uts,
        "UAS": uas,
        "Nilai Akhir (Sistem)": finalScore,
        "Predikat": finalScore >= 90 ? "A" : finalScore >= 80 ? "B" : finalScore >= 75 ? "C" : "D"
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(dataToExport);
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Nilai Siswa");
    XLSX.writeFile(wb, `rekap_nilai_${selectedClass}_Fisika.xlsx`);
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubject) {
      alert("Mata pelajaran belum dipilih atau database mata pelajaran kosong.");
      return;
    }
    if (!formClass) {
      alert("Kelas belum dipilih.");
      return;
    }
    if (formStartHour > formEndHour) {
      alert("Jam mulai tidak bisa melebihi jam selesai.");
      return;
    }

    try {
      const scheduleId = `sched_${Date.now()}`;
      await setDoc(doc(db, "teacher_schedules", scheduleId), {
        id: scheduleId,
        teacherId,
        teacherName,
        day: formDay,
        startHour: formStartHour,
        endHour: formEndHour,
        subject: formSubject,
        kelas: formClass
      });
      alert("Jadwal mengajar berhasil ditambahkan.");
    } catch (err) {
      alert("Gagal menambahkan jadwal mengajar.");
    }
  };

  const jamSlots = [
    { jam: 1, start: "07:00", end: "07:40" },
    { jam: 2, start: "07:40", end: "08:20" },
    { jam: 3, start: "08:20", end: "09:00" },
    { jam: 4, start: "09:00", end: "09:40" },
    { jam: 5, start: "10:00", end: "10:40" },
    { jam: 6, start: "10:40", end: "11:20" },
    { jam: 7, start: "11:20", end: "12:00" },
    { jam: 8, start: "12:30", end: "13:00" },
    { jam: 9, start: "13:10", end: "13:50" },
    { jam: 10, start: "13:50", end: "14:30" },
    { jam: 11, start: "14:30", end: "15:10" }
  ];

  const indonesianDays = ["MINGGU", "SENIN", "SELASA", "RABU", "KAMIS", "JUMAT", "SABTU"];
  const currentDayIndicator = indonesianDays[currentDateState.getDay()];
  const currentClockTime = `${String(currentDateState.getHours()).padStart(2, '0')}:${String(currentDateState.getMinutes()).padStart(2, '0')}`;

  const getActiveScheduleNow = () => {
    for (const sched of teacherSchedules) {
      if (sched.day === currentDayIndicator) {
        const sSlot = jamSlots.find(j => j.jam === sched.startHour);
        const eSlot = jamSlots.find(j => j.jam === sched.endHour);
        if (sSlot && eSlot) {
          if (currentClockTime >= sSlot.start && currentClockTime <= eSlot.end) {
            return {
              schedule: sched,
              startStr: sSlot.start,
              endStr: eSlot.end
            };
          }
        }
      }
    }
    return null;
  };

  const activeTeachingNow = getActiveScheduleNow();

  const teachingClasses = Array.from(new Set(teacherSchedules.map(sc => String(sc.kelas || "")))) as string[];
  teachingClasses.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const activeTeachingSubjects = Array.from(new Set(teacherSchedules.map(sc => String(sc.subject || "")).filter(Boolean))) as string[];
  activeTeachingSubjects.sort((a, b) => a.localeCompare(b));

  const extractedIpks: { text: string; tp: string; materi: string }[] = [];
  if (matrixData && matrixData.matriks) {
    matrixData.matriks.forEach((mItem: any) => {
      mItem.tujuanPembelajaran?.forEach((tpItem: any) => {
        tpItem.ipk?.forEach((ipkStr: string) => {
          const cleanIpkText = ipkStr ? ipkStr.replace(/^\d+\.\d+\s*/, "").trim() : "";
          if (cleanIpkText) {
            extractedIpks.push({
              text: cleanIpkText,
              tp: tpItem.tp || "",
              materi: tpItem.materi || "",
            });
          }
        });
      });
    });
  }

  const chartData = prepareChartData();

  const filteredRecaps = mapelRecaps.filter(item => {
    const matchesSearch = item.studentName.toLowerCase().includes(recapSearch.toLowerCase()) ||
                          (item.studentNis && item.studentNis.toLowerCase().includes(recapSearch.toLowerCase()));
    const matchesClass = recapClassFilter ? item.kelas === recapClassFilter : true;
    const matchesStatus = recapStatusFilter ? item.status === recapStatusFilter : true;
    return matchesSearch && matchesClass && matchesStatus;
  });

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        
        {/* Header line with switch account capability */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                Akun Guru Mata Pelajaran
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1 flex items-center gap-2">
              <BookOpen className="text-teal-600 h-7 w-7" />
              Portal Guru Mapel: {teacherName}
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Kelola absensi harian, modul ajar AI, rancang ujian/bank soal, dan lakukan analisis statistik performa akademik.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">Pilih Kelas Mengajar:</span>
            <select
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-sm"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
            >
              {teachingClasses.length === 0 ? (
                <option value="">-- Belum Ada Jadwal --</option>
              ) : (
                teachingClasses.map(cl => <option key={cl} value={cl}>{cl}</option>)
              )}
            </select>

            <button
              onClick={() => setShowScheduleSettings(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              <Sliders className="h-4 w-4 text-teal-400" />
              Jadwal Mengajar
            </button>

            {isHomoRoomRegistered ? (
              <button
                onClick={onSwitchToHomeroom}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-xl text-xs font-semibold text-white shadow-md transition"
              >
                <SwitchCamera className="h-4 w-4" />
                Beralih ke Walikelas
              </button>
            ) : (
              <span className="text-xs bg-slate-200 text-slate-500 px-3 py-2 rounded-xl italic font-medium cursor-not-allowed border border-slate-200/40">
                Bukan Walikelas
              </span>
            )}
          </div>
        </div>

        {/* Real-time Ticking Clock & Active Teaching Alert Indicator */}
        <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-indigo-500" />
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">WAKTU SISTEM BROWSER LIVE:</span>
            <span className="text-xs font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
              {currentDayIndicator}, {currentClockTime}
            </span>
          </div>

          {activeTeachingNow ? (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl animate-pulse">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
              <span className="text-xs font-semibold tracking-tight">
                🚨 <span className="font-bold border-b border-amber-400 pb-0.5">JADWAL SEKARANG DIKELAS:</span> Anda menjabat jam mengajar <span className="font-bold underline text-amber-900">{activeTeachingNow.schedule.subject}</span> di kelas <span className="font-extrabold text-amber-900">{activeTeachingNow.schedule.kelas}</span> ({activeTeachingNow.startStr} - {activeTeachingNow.endStr} / Jam Ke {activeTeachingNow.schedule.startHour}-{activeTeachingNow.schedule.endHour})!
              </span>
            </div>
          ) : (
            <div className="text-xs text-slate-500 font-medium text-slate-400">
              ☕ Tidak ada jadwal kelas aktif saat ini.
            </div>
          )}
        </div>

        {/* Dynamic Timetable Grid (Selalu Tampil di Dashboard Guru) */}
        <div className="mb-6 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 mb-4">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-indigo-500" />
                Jadwal Mengajar Mingguan ({teacherName})
              </h2>
              <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                <span className="font-semibold text-slate-600">Keterangan Warna:</span>
                <span className="flex items-center gap-1">
                  <span className="inline-block w-3 h-3 rounded bg bg-emerald-500 border border-emerald-600"></span> 
                  <span className="text-emerald-700 font-semibold">Sedang Mengajar (Aktif)</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block w-3 h-3 rounded bg-amber-100 border border-amber-300"></span> 
                  <span className="text-amber-700 font-semibold">Belum Mulai / Standby</span>
                </span>
              </p>
            </div>
            <span className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100 self-start sm:self-auto">
              Real-time Sync & Time Detection
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-200 min-w-[950px] text-center text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-700 font-semibold font-sans border-b border-slate-300">
                  <th className="py-3 px-2 border border-slate-200 w-20 bg-slate-100 text-center font-bold text-slate-800">
                    HARI
                  </th>
                  {jamSlots.map(slot => (
                    <th key={slot.jam} className="py-2 px-1 border border-slate-200 font-medium font-sans">
                      <div className="font-extrabold text-slate-900 text-xs">Jam {slot.jam}</div>
                      <div className="text-[9px] text-slate-500 font-mono mt-0.5">{slot.start} - {slot.end}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {["SENIN", "SELASA", "RABU", "KAMIS", "JUMAT"].map((dayName) => {
                  const abbreviationMap: Record<string, string> = {
                    "SENIN": "Se",
                    "SELASA": "Se",
                    "RABU": "Ra",
                    "KAMIS": "Ka",
                    "JUMAT": "Ju"
                  };
                  const displayAbbr = abbreviationMap[dayName] || dayName;
                  
                  return (
                    <tr key={dayName} className="hover:bg-slate-50/30">
                      <td className="py-4 px-2 border border-slate-200 font-bold bg-slate-100/80 text-slate-800 uppercase select-none w-20 text-center">
                        <div className="text-sm font-black tracking-tight text-slate-900">{displayAbbr}</div>
                        <div className="text-[9px] text-slate-400 tracking-wider font-semibold font-sans mt-0.5">{dayName}</div>
                      </td>
                      {jamSlots.map(slot => {
                        // Find matching teacher schedule
                        const sched = teacherSchedules.find(sc => 
                          sc.day === dayName && 
                          slot.jam >= sc.startHour && 
                          slot.jam <= sc.endHour
                        );
                        
                        // Check if physically active now
                        const isToday = currentDayIndicator === dayName;
                        const isCurrentSlotTime = currentClockTime >= slot.start && currentClockTime <= slot.end;
                        const isCellActive = isToday && isCurrentSlotTime;

                        if (sched) {
                          return (
                            <td 
                              key={slot.jam} 
                              className={`p-2.5 border border-slate-200 transition-all duration-200 select-none ${
                                isCellActive 
                                  ? "bg-emerald-500 text-white border-emerald-600 ring-2 ring-emerald-400 ring-inset shadow-inner font-extrabold" 
                                  : "bg-amber-50/90 hover:bg-amber-100 text-amber-950 border-amber-200/80"
                              }`}
                            >
                              <div className={`text-[10px] uppercase font-bold tracking-tight truncate max-w-[120px] mx-auto ${
                                isCellActive ? "text-emerald-100" : "text-amber-800"
                              }`}>
                                {sched.subject}
                              </div>
                              <div className="text-[12px] font-extrabold tracking-wide mt-1.5 truncate max-w-[120px] mx-auto">
                                {sched.kelas}
                              </div>
                              {isCellActive && (
                                <span className="inline-flex mt-1.5 pb-0.5 px-2 rounded bg-emerald-700 text-[8px] font-bold uppercase tracking-wider animate-pulse">
                                  ACTIVE NOW
                                </span>
                              )}
                            </td>
                          );
                        } else {
                          return (
                            <td key={slot.jam} className="p-3 border border-slate-100 bg-slate-50/10 text-slate-300 font-mono text-[10px]">
                              -
                            </td>
                          );
                        }
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Outer Tabs */}
        <div className="flex flex-wrap gap-2 p-1 bg-slate-200/60 rounded-xl max-w-4xl mb-6 shadow-inner">
          <button
            onClick={() => setActiveTab("absensi")}
            className={`flex-1 min-w-[120px] py-1.5 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "absensi" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Absensi & Jurnal
          </button>
          <button
            onClick={() => setActiveTab("rekap_absensi")}
            className={`flex-1 min-w-[120px] py-1.5 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "rekap_absensi" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Rekap Presensi ({mapelRecaps.length})
          </button>
          <button
            onClick={() => setActiveTab("rpp")}
            className={`flex-1 min-w-[120px] py-1.5 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "rpp" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            MODUL RPPM
          </button>
          <button
            onClick={() => setActiveTab("soal")}
            className={`flex-1 min-w-[120px] py-1.5 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "soal" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Bank Soal (AI)
          </button>
          <button
            onClick={() => setActiveTab("prota")}
            className={`flex-1 min-w-[120px] py-1.5 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "prota" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Prota & Prosem
          </button>
          <button
            onClick={() => setActiveTab("nilai")}
            className={`flex-1 min-w-[120px] py-1.5 text-center rounded-lg text-xs font-semibold tracking-tight transition ${
              activeTab === "nilai" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Input & Analisis Nilai
          </button>
        </div>

        {/* Dashboard Content Panes */}
        <div className="space-y-6">

          {/* Tab 1: Absensi Siswa & Jurnal Mengajar */}
          {activeTab === "absensi" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Absensi Sheet (Left Side) */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                      <UserCheck className="text-teal-600 h-5 w-5" />
                      Absensi Harian Siswa (Kelas {selectedClass})
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">Berikan penilaian kehadiran harian. Status otomatis sinkron untuk monitoring wali kelas dan BK.</p>
                  </div>
                  <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2 py-1 rounded">Tanggal: {new Date().toLocaleDateString("id")}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] font-semibold uppercase">
                        <th className="py-2.5 px-4 font-sans">Nama Siswa</th>
                        <th className="py-2.5 px-4 font-sans text-center">Status Kehadiran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {students.length === 0 ? (
                        <tr>
                          <td colSpan={2} className="py-12 text-center text-slate-400 font-medium">
                            {selectedClass ? "Tidak ada data siswa untuk kelas ini." : "Silakan masukkan Jadwal Mengajar terlebih dahulu melalu tombol 'Jadwal Mengajar'."}
                          </td>
                        </tr>
                      ) : (
                        students.map(st => (
                          <tr key={st.id} className="hover:bg-slate-50/50">
                            <td className="py-3 px-4 font-semibold text-slate-800">{st.nama} <span className="text-[10px] text-slate-400">({st.nis})</span></td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-center gap-1.5">
                                {["Hadir", "Sakit", "Izin", "Alpa", "Terlambat"].map(status => {
                                  const isSelected = absensiMap[st.id] === status;
                                  return (
                                    <button
                                      key={status}
                                      type="button"
                                      onClick={() => setAbsensiMap({ ...absensiMap, [st.id]: status as any })}
                                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${
                                        isSelected
                                          ? status === "Hadir" ? "bg-emerald-500 text-white shadow-sm"
                                            : status === "Sakit" ? "bg-amber-500 text-white shadow-sm"
                                            : status === "Izin" ? "bg-blue-500 text-white shadow-sm"
                                            : status === "Alpa" ? "bg-rose-500 text-white shadow-sm"
                                            : "bg-orange-500 text-white shadow-sm"
                                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                                      }`}
                                    >
                                      {status}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Jurnal Mengajar (Right Side) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-2">
                    <FileText className="text-amber-500 h-5 w-5" />
                    Jurnal Mengajar Harian
                  </h3>
                  <p className="text-xs text-slate-400 mb-4">Catat ringkasan kompetensi dasar / materi pokok yang diajarkan pada sesi hari ini.</p>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Mata Pelajaran</label>
                      <select
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500 cursor-pointer"
                        value={journalSubject}
                        onChange={(e) => setJournalSubject(e.target.value)}
                      >
                        <option value="">-- Pilih Mata Pelajaran --</option>
                        {activeTeachingSubjects.map(sub => (
                          <option key={sub} value={sub}>{sub}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Kelas</label>
                        <input
                          type="text"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500"
                          placeholder="Misal: X-RPL 1"
                          value={journalClass}
                          onChange={(e) => setJournalClass(e.target.value)}
                        />
                        {selectedClass && (
                          <button
                            type="button"
                            onClick={() => setJournalClass(selectedClass)}
                            className="mt-1 text-[10px] text-teal-600 hover:underline flex items-center font-bold"
                          >
                            ⚡ Gunakan Kelas Aktif ({selectedClass})
                          </button>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Jam Mengajar</label>
                        <input
                          type="text"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500"
                          placeholder="Misal: Jam ke 1-2"
                          value={journalJamMengajar}
                          onChange={(e) => setJournalJamMengajar(e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Ringkasan Materi Diajarkan</label>
                      <textarea
                        rows={6}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                        placeholder="Contoh: Menjelaskan Hukum Newton I, II, dan III disertai dengan pembahasan soal-soal hitungan percepatan mobil."
                        value={jurnalMateri}
                        onChange={(e) => setJurnalMateri(e.target.value)}
                      ></textarea>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4 mt-6">
                  <button
                    onClick={handleSaveAbsensi}
                    disabled={saving}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold leading-6 transition shadow-md disabled:bg-teal-300"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? "Sedang Menyimpan..." : "Simpan Absensi & Jurnal"}
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* Tab Rekap Presensi */}
          {activeTab === "rekap_absensi" && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
              
              {/* Header inside layout */}
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-sans">
                    <FileSpreadsheet className="text-teal-600 h-5 w-5" />
                    Rekapitulasi Presensi Kehadiran Siswa
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Histori lengkap pelaporan kehadiran oleh Anda selaku Guru Mata Pelajaran.
                  </p>
                </div>
                
                <button
                  type="button"
                  onClick={() => handleDownloadRecapExcel(filteredRecaps)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 cursor-pointer text-white text-xs font-bold rounded-lg shadow-sm transition-all duration-200"
                >
                  <Download className="h-4 w-4" />
                  Unduh Excel (.xlsx)
                </button>
              </div>

              {/* Statistics Widgets */}
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center shadow-2xs">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Total Tercatat</div>
                  <div className="text-lg font-black text-slate-800 mt-0.5">{filteredRecaps.length}</div>
                </div>
                <div className="bg-emerald-50/50 p-3 rounded-xl border border-emerald-100 text-center shadow-2xs">
                  <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-tight">Hadir</div>
                  <div className="text-lg font-black text-emerald-700 mt-0.5">
                    {filteredRecaps.filter(r => r.status === "Hadir").length}
                  </div>
                </div>
                <div className="bg-amber-50/50 p-3 rounded-xl border border-amber-100 text-center shadow-2xs">
                  <div className="text-[10px] font-bold text-amber-600 uppercase tracking-tight">Sakit</div>
                  <div className="text-lg font-black text-amber-700 mt-0.5">
                    {filteredRecaps.filter(r => r.status === "Sakit").length}
                  </div>
                </div>
                <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-100 text-center shadow-2xs">
                  <div className="text-[10px] font-bold text-blue-600 uppercase tracking-tight">Izin</div>
                  <div className="text-lg font-black text-blue-700 mt-0.5">
                    {filteredRecaps.filter(r => r.status === "Izin").length}
                  </div>
                </div>
                <div className="bg-rose-50/50 p-3 rounded-xl border border-rose-100 text-center shadow-2xs">
                  <div className="text-[10px] font-bold text-rose-600 uppercase tracking-tight">Alpa</div>
                  <div className="text-lg font-black text-rose-700 mt-0.5">
                    {filteredRecaps.filter(r => r.status === "Alpa").length}
                  </div>
                </div>
                <div className="bg-orange-50/50 p-3 rounded-xl border border-orange-100 text-center shadow-2xs">
                  <div className="text-[10px] font-bold text-orange-600 uppercase tracking-tight">Terlambat</div>
                  <div className="text-lg font-black text-orange-700 mt-0.5">
                    {filteredRecaps.filter(r => r.status === "Terlambat").length}
                  </div>
                </div>
              </div>

              {/* Filters */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Cari Nama / NIS Siswa</label>
                  <input
                    type="text"
                    value={recapSearch}
                    onChange={(e) => setRecapSearch(e.target.value)}
                    placeholder="Masukkan nama siswa..."
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Filter Kelas</label>
                  <select
                    value={recapClassFilter}
                    onChange={(e) => setRecapClassFilter(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                  >
                    <option value="">Semua Kelas</option>
                    {teachingClasses.map(cl => (
                      <option key={cl} value={cl}>{cl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Filter Kehadiran</label>
                  <select
                    value={recapStatusFilter}
                    onChange={(e) => setRecapStatusFilter(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                  >
                    <option value="">Semua Status</option>
                    {["Hadir", "Sakit", "Izin", "Alpa", "Terlambat"].map(status => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      setRecapSearch("");
                      setRecapClassFilter("");
                      setRecapStatusFilter("");
                    }}
                    className="w-full py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold transition"
                  >
                    Reset Filter
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-sans">
                      <th className="py-3 px-4">Tanggal & Jam</th>
                      <th className="py-3 px-4">Kelas</th>
                      <th className="py-3 px-4">Mata Pelajaran</th>
                      <th className="py-3 px-4">Nama Siswa / NIS</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4">Tipe Pengiriman</th>
                      <th className="py-3 px-4 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRecaps.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-16 text-center text-slate-400 font-medium">
                          Tidak ditemukan data rekap presensi yang sesuai.
                        </td>
                      </tr>
                    ) : (
                      filteredRecaps.map((item) => {
                        let statusColor = "bg-gray-100 text-gray-800";
                        if (item.status === "Hadir") statusColor = "bg-emerald-100 text-emerald-800 animate-fade";
                        else if (item.status === "Sakit") statusColor = "bg-amber-100 text-amber-800";
                        else if (item.status === "Izin") statusColor = "bg-blue-100 text-blue-800";
                        else if (item.status === "Alpa") statusColor = "bg-rose-100 text-rose-800";
                        else if (item.status === "Terlambat") statusColor = "bg-orange-100 text-orange-900";

                        const isLanjutan = item.submissionType?.includes("Lanjutan");

                        return (
                          <tr key={item.id} className="hover:bg-slate-50/50 transition">
                            <td className="py-4 px-4 font-medium text-slate-600">
                              <div>{item.date}</div>
                              <div className="text-[10px] text-slate-400 font-sans mt-0.5">{item.timeString || "Waktu n/a"}</div>
                            </td>
                            <td className="py-4 px-4">
                              <span className="px-2 py-0.5 font-bold text-[10px] bg-slate-900 text-white rounded">
                                {item.kelas}
                              </span>
                            </td>
                            <td className="py-4 px-4 font-semibold text-slate-900">
                              {item.subject}
                            </td>
                            <td className="py-4 px-4">
                              <div className="font-semibold text-slate-800">{item.studentName}</div>
                              <div className="text-[10px] font-mono text-slate-400">{item.studentNis || "-"}</div>
                            </td>
                            <td className="py-4 px-4 text-center">
                              <span className={`px-2 py-1 rounded-md text-[10px] font-extrabold uppercase ${statusColor}`}>
                                {item.status}
                              </span>
                            </td>
                            <td className="py-4 px-4">
                              <span className={`inline-flex px-2 py-0.5 font-semibold rounded text-[9px] ${
                                isLanjutan ? "bg-amber-50 text-amber-700 border border-amber-200/60" : "bg-teal-50 text-teal-800 border border-teal-200/60"
                              }`}>
                                {item.submissionType || "Utama (BK & Admin)"}
                              </span>
                            </td>
                            <td className="py-4 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleDeleteRecap(item.id)}
                                className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition"
                                title="Hapus catatan"
                              >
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
            </div>
          )}

          {/* Tab 2: Modul Ajar RPP (AI) */}
          {activeTab === "rpp" && (
            <div className="space-y-6">
              {/* Sub-tab selection for RPP */}
              <div className="flex flex-wrap gap-2 p-1.5 bg-slate-100/80 backdrop-blur rounded-xl max-w-xl">
                <button
                  type="button"
                  onClick={() => setRppSubTab("rpp_ai")}
                  className={`flex-1 py-1.5 px-3 text-center rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    rppSubTab === "rpp_ai"
                      ? "bg-white text-teal-700 shadow-sm font-extrabold"
                      : "text-slate-605 hover:text-slate-900"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-teal-600 animate-pulse" />
                  RPPM
                </button>
                <button
                  type="button"
                  onClick={() => setRppSubTab("matrix_cp")}
                  className={`flex-1 py-1.5 px-3 text-center rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    rppSubTab === "matrix_cp"
                      ? "bg-white text-teal-700 shadow-sm font-extrabold"
                      : "text-slate-605 hover:text-slate-900"
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5 text-indigo-600" />
                  CP-TP-ATP
                </button>
              </div>

              {rppSubTab === "rpp_ai" ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Form Input RPP */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm h-fit space-y-4">
                <div>
                  <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-1">
                    <Sparkles className="text-teal-600 h-5 w-5" />
                    MODUL RPPM
                  </h3>
                  <p className="text-[11px] text-slate-400">Penyusunan RPP/Modul Ajar Mingguan (RPPM) inovatif berbasis pendekatan nalar kritis mendalam.</p>
                </div>

                <div className="space-y-4">
                  {/* Target Class Input */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Kelas Target (Bisa Diketik Manual)</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500"
                      placeholder="Misal: X RPL 1"
                      value={rppClass}
                      onChange={(e) => setRppClass(e.target.value)}
                    />
                    {selectedClass && rppClass !== selectedClass && (
                      <button
                        type="button"
                        onClick={() => setRppClass(selectedClass)}
                        className="mt-1 text-[10px] text-teal-600 hover:underline flex items-center font-bold"
                      >
                        ⚡ Gunakan Kelas Aktif ({selectedClass})
                      </button>
                    )}
                  </div>

                  {/* Target Subject Input */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Mata Pelajaran (Bisa Diketik Manual)</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500"
                      placeholder="Misal: Fisika / Pemrograman"
                      value={rppSubject}
                      onChange={(e) => setRppSubject(e.target.value)}
                    />
                  </div>

                  {/* Topic Input */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Topik Pembelajaran Pokok</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 font-semibold text-slate-800"
                      placeholder="Contoh: Perawatan Sistem Alarm Sepeda Motor / Hukum Newton"
                      value={rppTopic}
                      onChange={(e) => setRppTopic(e.target.value)}
                    />
                  </div>

                  {/* Dropdown IPK for Topik */}
                  {extractedIpks.length > 0 && (
                    <div className="bg-slate-50/50 p-3 rounded-xl border border-slate-200/60 shadow-sm space-y-1.5 animate-fade">
                      <label className="block text-[10px] font-extrabold text-teal-700 flex items-center gap-1.5 uppercase tracking-wide">
                        <Cpu className="h-3 w-3 text-teal-600 animate-pulse" />
                        Pilih dari Kompetensi / IPK Hasil CP-TP-ATP:
                      </label>
                      <select
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-[11.5px] font-bold text-slate-700 focus:ring-1 focus:ring-teal-500 focus:border-teal-500 cursor-pointer font-sans"
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            setRppTopic(val);
                            const correspondingIpkObj = extractedIpks.find(item => item.text === val);
                            if (correspondingIpkObj) {
                              if (correspondingIpkObj.tp) {
                                setRppAdditional((prev) => {
                                  const textToAdd = `Tujuan Pembelajaran (TP): ${correspondingIpkObj.tp}\nMateri Pokok: ${correspondingIpkObj.materi}`;
                                  if (prev && prev.includes(correspondingIpkObj.tp)) return prev;
                                  return prev ? `${prev}\n\n${textToAdd}` : textToAdd;
                                });
                              }
                            }
                          }
                        }}
                        defaultValue=""
                      >
                        <option value="">-- Hubungkan dengan IPK Tergenerate --</option>
                        {extractedIpks.map((ipkObj, idx) => (
                          <option key={idx} value={ipkObj.text}>
                            {ipkObj.text.length > 80 ? ipkObj.text.substring(0, 80) + "..." : ipkObj.text}
                          </option>
                        ))}
                      </select>
                      <p className="text-[9px] text-slate-500 font-medium leading-relaxed italic">
                        💡 Memilih IPK dari dropdown akan otomatis mengisi Topik dan menyinkronkan Tujuan Pembelajaran & Materi rujukan ke dalam kolom instruksi pembuatan modul ajar.
                      </p>
                    </div>
                  )}

                  {/* Upload Word / Text Template Area */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Template Word (.docx/.doc) / Berkas</label>
                    <div className="border border-dashed border-slate-300 rounded-xl p-3 bg-slate-50 text-center hover:border-teal-500 hover:bg-slate-50/80 transition cursor-pointer relative">
                      <input
                        type="file"
                        accept=".docx,.doc,.txt,.md"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setUploadedTemplateName(file.name);
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              const text = event.target?.result as string;
                              setUploadedTemplateContent(text || `Template Custom Format: ${file.name}`);
                              alert(`Karakteristik template "${file.name}" berhasil diunggah! AI akan menyusun dokumen seirama dengan struktur template.`);
                            };
                            reader.readAsText(file);
                          }
                        }}
                      />
                      <Upload className="h-5 w-5 mx-auto text-slate-400 mb-1" />
                      {uploadedTemplateName ? (
                        <div>
                          <p className="text-[10px] font-bold text-teal-700 truncate">{uploadedTemplateName}</p>
                          <p className="text-[8px] text-slate-400">Template Terpasang & Siap Disinkronkan</p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-[10px] font-bold text-slate-600">Pilih / Seret Berkas Template</p>
                          <p className="text-[8px] text-slate-400">Mendukung file .docx, .doc, .txt</p>
                        </div>
                      )}
                    </div>

                    <div className="mt-2 flex flex-col gap-1 text-[9.5px]">
                      <div className="flex justify-between items-center">
                        <button
                          type="button"
                          onClick={() => {
                            const sampleText = `[IDENTITAS AJAR DEEP LEARNING GURU-SIMPEL]
- Satuan Pendidikan: SMA GURU-SIMPEL
- Mata Pelajaran: [MATA_PELAJARAN]
- Kelas / Sesi: [KELAS]
- Alokasi Sesi: 2 JP Sesi Utama

[ELEMEN DEEP LEARNING - PEMAHAMAN MAKSIMAL & HOTS]
Mendorong pemahaman konseptual, transfer pengetahuan batin, dan daya kritis siswa secara optimal.

[PERTANYAAN PEMANTIK DEEP LEARNING]
- Masalah krusial apa yang akan kita bedah bersama siswa?

[ALUR KEGIATAN PEMBELAJARAN (DEEP LEARNING CONCEPT)]
- TAHAP 1: ATENSI & KONEKSI (Membangkitkan batin, fokus emosi, dan nalar awal siswa)
- TAHAP 2: INVESTIGASI & REKONSTRUKSI KONSEP (Diskusi kelompok kritis mendalam memecahkan tantangan)
- TAHAP 3: REFLEKSI MENDALAM & TRANSFER (Aplikasi nyata dalam proyek kehidupan sehari-hari)

[RUBRIK ASESMEN & EVALUASI]
- Uji Pemahaman kritis mendalam berbasis tantangan orisinal siswa.`;
                            setUploadedTemplateName("Template_DeepLearning_GuruSimpel.txt");
                            setUploadedTemplateContent(sampleText);
                            alert("Template Terstandar Deep Learning aktif!");
                          }}
                          className="text-teal-700 hover:underline font-bold flex items-center gap-1"
                        >
                          ⚡ Gunakan Template Standar
                        </button>
                        
                        <button
                          type="button"
                          onClick={() => {
                            const sampleText = `[IDENTITAS AJAR DEEP LEARNING GURU-SIMPEL]
- Satuan Pendidikan: SMA GURU-SIMPEL
- Mata Pelajaran: [MATA_PELAJARAN]
- Kelas / Sesi: [KELAS]
- Alokasi Sesi: 2 JP Sesi Utama

[ELEMEN DEEP LEARNING - PEMAHAMAN MAKSIMAL & HOTS]
Mendorong pemahaman konseptual, transfer pengetahuan batin, dan daya kritis siswa secara optimal.

[PERTANYAAN PEMANTIK DEEP LEARNING]
- Masalah krusial apa yang akan kita bedah bersama siswa?

[ALUR KEGIATAN PEMBELAJARAN (DEEP LEARNING CONCEPT)]
- TAHAP 1: ATENSI & KONEKSI (Membangkitkan batin, fokus emosi, dan nalar awal siswa)
- TAHAP 2: INVESTIGASI & REKONSTRUKSI KONSEP (Diskusi kelompok kritis mendalam memecahkan tantangan)
- TAHAP 3: REFLEKSI MENDALAM & TRANSFER (Aplikasi nyata dalam proyek kehidupan sehari-hari)

[RUBRIK ASESMEN & EVALUASI]
- Uji Pemahaman kritis mendalam berbasis tantangan orisinal siswa.`;
                            downloadAsWord("Template_Kurikulum_Deep_Learning_Standar", sampleText);
                          }}
                          className="text-slate-500 hover:text-slate-700 hover:underline flex items-center gap-0.5"
                          title="Unduh file format template murni (.doc)"
                        >
                          <Download className="h-3 w-3 inline text-slate-400" />
                          Unduh Berkas Template
                        </button>
                      </div>

                      {uploadedTemplateName && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedTemplateName("");
                            setUploadedTemplateContent("");
                          }}
                          className="text-rose-500 hover:underline font-bold text-left self-start"
                        >
                          ❌ Hapus Template Uploaded
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Additional description */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Aspirasi Tambahan / Keterangan Khusus</label>
                    <textarea
                      rows={2}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500"
                      placeholder="Contoh: Tambahkan fokus stimulasi interaktif dan rubrik penilaian nalar kritis kelompok."
                      value={rppAdditional}
                      onChange={(e) => setRppAdditional(e.target.value)}
                    ></textarea>
                  </div>

                  <button
                    onClick={handleGenerateRPP}
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold leading-6 transition shadow-md disabled:bg-slate-400 cursor-pointer"
                  >
                    <Cpu className="h-4 w-4 text-teal-400 animate-pulse" />
                    {loading ? "Menyusun Berbasis Deep Learning..." : "Generate RPP dengan AI"}
                  </button>
                </div>
              </div>

              {/* RRP Rerender Pane */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm min-h-[400px] flex flex-col justify-between">
                <div>
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 mb-4">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                        <FileText className="text-teal-600 h-4 w-4" />
                        Dokumen RPP yang Dihasilkan
                      </h3>
                      {uploadedTemplateName && (
                        <p className="text-[10px] text-teal-600 font-semibold mt-0.5">Custom Format: Mengikuti struktur "{uploadedTemplateName}" secara seragam.</p>
                      )}
                    </div>
                    {generatedRPP && (
                      <div className="flex flex-wrap gap-2">
                        {/* Buat LKPD Button */}
                        <button
                          onClick={handleGenerateLKPD}
                          disabled={generatingLKPD || loading}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow transition disabled:bg-indigo-305"
                        >
                          {generatingLKPD ? (
                            <>
                              <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-white"></span>
                              <span>Membuat LKPD...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>{generatedLKPD ? "Buat Ulang LKPD" : "Buat LKPD"}</span>
                            </>
                          )}
                        </button>

                        {/* Download Active Preview Button */}
                        {previewMode === "rpp" ? (
                          <button
                            onClick={() => downloadAsWord((rppTopic || "Modul_Ajar") + "_Deep_Learning", generatedRPP)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow transition"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Unduh RPP (.docx)
                          </button>
                        ) : (
                          <button
                            onClick={() => downloadLKPDAsWord((rppTopic || "LKPD") + "_Deep_Learning", generatedLKPD)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow transition"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Unduh LKPD (.docx)
                          </button>
                        )}

                        <button
                          onClick={handleSaveRPP}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold border-b border-emerald-800 shadow"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Simpan RPP Ini
                        </button>
                      </div>
                    )}
                  </div>

                  {loading ? (
                    <div className="flex flex-col items-center justify-center py-24 space-y-3">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600"></div>
                      <p className="text-xs text-teal-700 font-bold">Gemini AI sedang memformulasikan Modul Pembelajaran Deep Learning...</p>
                      <p className="text-[10px] text-slate-400 italic">Meresap struktur template agar format keluaran 100% seragam & presisi.</p>
                    </div>
                  ) : generatingLKPD ? (
                    <div className="flex flex-col items-center justify-center py-24 space-y-3 bg-slate-50 border border-slate-200 rounded-2xl">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                      <p className="text-xs text-indigo-700 font-bold">Gemini AI sedang menyusun Lembar Kerja Peserta Didik (LKPD) berbasis nalar kritis...</p>
                      <p className="text-[10px] text-slate-400 italic">Menyelaraskan aktivitas Memahami, Mengaplikasi, dan Merefleksi.</p>
                    </div>
                  ) : generatedRPP ? (
                    <div className="space-y-4">
                      {/* Tabs Switcher */}
                      {generatedLKPD && (
                        <div className="flex border-b border-slate-200">
                          <button
                            type="button"
                            onClick={() => setPreviewMode("rpp")}
                            className={`px-4 py-2 text-xs font-extrabold -mb-px border-b-2 transition flex items-center gap-1.5 ${
                              previewMode === "rpp"
                                ? "border-teal-600 text-teal-700"
                                : "border-transparent text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Modul Ajar / RPP
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewMode("lkpd")}
                            className={`px-4 py-2 text-xs font-extrabold -mb-px border-b-2 transition flex items-center gap-1.5 ${
                              previewMode === "lkpd"
                                ? "border-indigo-600 text-indigo-700"
                                : "border-transparent text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5 text-indigo-500 animate-pulse" />
                            LKPD (Lembar Kerja Siswa)
                          </button>
                        </div>
                      )}

                      <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 md:p-6 overflow-y-auto max-h-[600px] shadow-inner">
                        {previewMode === "lkpd" && generatedLKPD ? (
                          (() => {
                            try {
                              const parsed = JSON.parse(generatedLKPD);
                              return (
                                <div className="bg-white border-b-4 border-indigo-500 shadow-md rounded-lg p-6 md:p-8 max-w-2xl mx-auto min-h-[400px] text-left">
                                  {/* Header letterhead preview */}
                                  <div className="border-b-2 border-double border-indigo-650 pb-3 mb-5 text-center">
                                    <h4 className="font-extrabold text-slate-800 text-[13px] tracking-wide uppercase">GURU-SIMPEL LKPD PREVIEW</h4>
                                    <p className="text-[9.5px] text-indigo-600 italic font-semibold tracking-wider">Lembar Kerja Peserta Didik - Pendekatan Deep Learning</p>
                                  </div>
                                  <div 
                                    className="w-full text-slate-800"
                                    dangerouslySetInnerHTML={{ __html: generateOfficialLKPD_HTML(parsed, false) }}
                                  />
                                </div>
                              );
                            } catch (err) {
                              console.error("Failed to parse local lkpd JSON:", err);
                              return <pre className="text-xs bg-red-50 p-4 text-red-600 whitespace-pre-wrap">{generatedLKPD}</pre>;
                            }
                          })()
                        ) : (
                          (() => {
                            if (generatedRPP.trim().startsWith("{")) {
                              try {
                                const parsed = JSON.parse(generatedRPP);
                                return (
                                  <div 
                                    className="w-full text-center"
                                    dangerouslySetInnerHTML={{ __html: generateOfficialRPP_HTML(parsed, false) }}
                                  />
                                );
                              } catch (err) {
                                console.error("Failed to parse local preview JSON:", err);
                              }
                            }
                            
                            return (
                              /* Sheet wrapper */
                              <div className="bg-white border-b-4 border-teal-500 shadow-md rounded-lg p-6 md:p-8 max-w-2xl mx-auto min-h-[400px]">
                                {/* Header letterhead preview */}
                                <div className="border-b-2 border-double border-teal-600 pb-3 mb-5 text-center">
                                  <h4 className="font-extrabold text-slate-800 text-[13px] tracking-wide uppercase">GURU-SIMPEL MODUL AJAR PREVIEW</h4>
                                  <p className="text-[9.5px] text-teal-600 italic font-semibold tracking-wider">Kurikulum Pendekatan Deep Learning Terstandar</p>
                                </div>
                                
                                {/* Rendered HTML content */}
                                <div 
                                  className="space-y-3"
                                  dangerouslySetInnerHTML={{ __html: convertMarkdownToHtml(generatedRPP, false) }}
                                />
                              </div>
                            );
                          })()
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-400 text-center">
                      <FileText className="h-12 w-12 mb-2 text-slate-300" />
                      <p className="text-xs font-bold text-slate-600">Belum ada dokumen yang dihasilkan.</p>
                      <p className="text-[10px] text-slate-400 px-6 mt-1 max-w-sm">
                        Kustomisasi target kelas, mata pelajaran, pasang template Word pemandu, tulis topik pembelajaran di panel kiri, lalu klik <b>Generate RPP dengan AI</b> untuk menyusun modul ajar seragam berformat dinamis.
                      </p>
                    </div>
                  )}
                </div>

                {/* History list of saved RPPs */}
                <div className="border-t border-slate-100 pt-4 mt-6">
                  <h4 className="font-bold text-slate-700 text-[11px] mb-2 flex items-center gap-1">
                    <span>⚡ Riwayat RPP Tersimpan Anda:</span>
                    <span className="text-[9px] text-slate-400 font-normal">(Klik untuk preview & unduh dalam format Word seragam)</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {savedRPPs.length === 0 ? (
                      <span className="text-[10px] text-slate-400 italic">Belum ada RPP tersimpan di cloud database.</span>
                    ) : (
                      savedRPPs.map(item => (
                        <div
                          key={item.id}
                          className="bg-teal-50 hover:bg-teal-100 border border-teal-100 px-3 py-1.5 rounded-lg text-[10px] font-semibold text-teal-700 cursor-pointer flex items-center gap-2 transition"
                          onClick={() => setGeneratedRPP(item.content)}
                        >
                          <FileText className="h-3.5 w-3.5 text-teal-500" />
                          <span className="truncate max-w-[120px]">{item.title}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadAsWord(item.title, item.content);
                            }}
                            className="p-0.5 rounded hover:bg-teal-250 text-teal-800 transition"
                            title="Unduh berkas Word langsung"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>
              ) : (
                <div className="space-y-6 animate-fade">
                  {/* GENERATOR MATRIKS CP -> TP -> IPK & ATP COMPONENT */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Input Form & Upload */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm h-fit space-y-4">
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-1">
                          <Cpu className="text-teal-600 h-5 w-5" />
                          Breakdown CP SMK ke ATP
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Analisis & breakdown dokumen Capaian Pembelajaran (CP) sesuai Panduan Pembelajaran SMK secara taksonomis ke TP, IPK, dan Alur Tujuan Pembelajaran.
                        </p>
                      </div>

                      <div className="space-y-4">
                        {/* 1. PDF FILE UPLOAD */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Upload Panduan CP SMK (.pdf, .docx, .txt)</label>
                          <div className="border border-dashed border-slate-300 rounded-xl p-3 bg-slate-50 text-center hover:border-teal-500 hover:bg-slate-50/80 transition cursor-pointer relative">
                            <input
                              type="file"
                              accept=".pdf,.docx,.doc,.txt,.md"
                              className="absolute inset-0 opacity-0 cursor-pointer"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  setUploadedPdfName(file.name);
                                  setUploadedPdfMimeType(file.type || "application/pdf");
                                  const reader = new FileReader();
                                  reader.onload = (event) => {
                                    const resultStr = event.target?.result as string;
                                    if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
                                      setUploadedPdfBase64(resultStr);
                                    } else {
                                      setCpExtraText((prev) => prev ? prev + "\n" + resultStr : resultStr);
                                    }
                                    alert(`Berkas CP SMK "${file.name}" berhasil dimuat! AI siap menganalisis struktur pembelajaran.`);
                                  };
                                  if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
                                    reader.readAsDataURL(file);
                                  } else {
                                    reader.readAsText(file);
                                  }
                                }
                              }}
                            />
                            <Upload className="h-5 w-5 mx-auto text-slate-400 mb-1" />
                            {uploadedPdfName ? (
                              <div>
                                <p className="text-[10px] font-bold text-teal-700 truncate">{uploadedPdfName}</p>
                                <p className="text-[8px] text-slate-400">Model Pembelajaran SMK Terbaca</p>
                              </div>
                            ) : (
                              <div>
                                <p className="text-[10px] font-bold text-slate-500">Pilih / Seret Berkas CP</p>
                                <p className="text-[8px] text-slate-400">Mendukung .pdf, .docx, .txt</p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 2. SUBJECT TARGET */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Elemen</label>
                          <input
                            type="text"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500 font-sans"
                            placeholder="Misal: Perawatan Kelistrikan Sepeda Motor (atau nama Elemen target)"
                            value={cpSubject}
                            onChange={(e) => setCpSubject(e.target.value)}
                          />
                        </div>

                        {/* Nama Sekolah */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Nama Sekolah / Satuan Pendidikan</label>
                          <input
                            type="text"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500 font-sans"
                            placeholder="Misal: SMK YPT 2 Purbalingga"
                            value={cpSchoolName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCpSchoolName(val);
                              localStorage.setItem("guru_simpel_school_name", val);
                            }}
                          />
                        </div>

                        {/* 3. CLASS SYSTEM */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Tingkat (kelas)</label>
                          <input
                            type="text"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:ring-1 focus:ring-teal-500 font-sans"
                            placeholder="Misal: XI atau 11"
                            value={cpClass}
                            onChange={(e) => setCpClass(e.target.value)}
                          />
                        </div>

                        {/* 3.5. SEMESTER DISTRIBUTION SYSTEM */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Pilihan Semester / Jangkauan Kurikulum
                          </label>
                          <select
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:ring-1 focus:ring-teal-500 font-sans cursor-pointer"
                            value={cpSemesterOption}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCpSemesterOption(val);
                              if (val === "4") {
                                setCpClass("XI / XII");
                              } else if (val === "2_xi") {
                                setCpClass("XI");
                              } else if (val === "2_xii") {
                                setCpClass("XII");
                              } else if (val === "2_x") {
                                setCpClass("X");
                              }
                            }}
                          >
                            <option value="4">4 Semester (Kelas XI & XII Berkelanjutan)</option>
                            <option value="2_xi">2 Semester (Khusus Kelas XI saja)</option>
                            <option value="2_xii">2 Semester (Khusus Kelas XII saja)</option>
                            <option value="2_x">2 Semester (Khusus Kelas X saja)</option>
                          </select>
                          <p className="text-[9.5px] text-teal-600 font-medium mt-1 leading-normal italic">
                            *Catatan: 4 Semester merangkai kontinu materi leveling Kelas XI (C1 s/d C4 belajar dasar/pemeliharaan) dan Kelas XII (C4 s/d C6 diagnosis/perbaikan & analisis).
                          </p>
                        </div>

                        {/* 4. FASE SELECTOR */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Fase Kurikulum</label>
                          <select
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:ring-1 focus:ring-teal-500 font-sans cursor-pointer"
                            value={cpFase}
                            onChange={(e) => setCpFase(e.target.value)}
                          >
                            <option value="F">Fase F (Umumnya Kelas XI & XII SMK)</option>
                            <option value="E">Fase E (Umumnya Kelas X SMK)</option>
                          </select>
                        </div>

                        {/* 5. MANUAL CP TEXT / ADDITIONS */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Catatan Tambahan / Salinan Teks CP / Instruksi Khusus</label>
                          <textarea
                            rows={3}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 bg-white text-slate-700 font-sans placeholder-slate-400"
                            placeholder="Contoh: Tambahkan secara eksplisit 'sistem pengaman (alarm/smart key)' pada bagian perawatan/perbaikan kelistrikan motor, dsb."
                            value={cpExtraText}
                            onChange={(e) => setCpExtraText(e.target.value)}
                          ></textarea>
                        </div>

                        {/* SUBMIT BUTTON */}
                        <button
                          type="button"
                          onClick={handleGenerateCPMatrix}
                          disabled={matrixLoading}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-md disabled:bg-slate-300 cursor-pointer"
                        >
                          <Cpu className="h-4 w-4 text-teal-300 animate-pulse" />
                          {matrixLoading ? "Menganalisis Panduan CP SMK..." : "Analisis & Breakdown CP dengan AI"}
                        </button>
                      </div>
                    </div>

                    {/* Right Column: Visual Breakdown & Editing Sheet */}
                    <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm min-h-[400px] flex flex-col justify-between">
                      {matrixLoading ? (
                        <div className="flex-grow flex flex-col items-center justify-center py-12 text-center space-y-4">
                          <Cpu className="h-10 w-10 text-teal-600 animate-spin" />
                          <div className="text-sm font-bold text-slate-800 animate-pulse">Sedang memindai & menyusun CP-TP-ATP (Kecepatan Dioptimalkan)...</div>
                          
                          <p className="text-[11.5px] text-slate-600 max-w-sm leading-relaxed">
                            <strong>Mengapa proses pemindaian memerlukan waktu?</strong><br />
                            AI sedang membedah dokumen CP secara utuh, memetakan taksonomi Bloom kognitif tingkat tinggi (HOTS) siswa, menjabarkan Indikator (IPK) terukur untuk setiap elemen, dan membagi struktur semester secara merata.
                          </p>

                          <div className="bg-teal-50/60 p-4.5 rounded-xl border border-teal-100 max-w-md text-left space-y-2 shadow-inner">
                            <span className="text-[10px] uppercase tracking-wider font-extrabold text-teal-800 block">⚡ Optimization Update</span>
                            <p className="text-[10.5px] text-teal-900 leading-normal font-medium">
                              Kami baru saja mempercepat mesin generasi dengan memotong narasasi teoretis berlebih, menyetel level berpikir terendah (<code className="bg-teal-100/80 px-1 py-0.5 rounded text-teal-950 font-bold">low-thinking mode</code>) pada model Gemini, dan menyederhanakan format token output. Kecepatan generasi kini meningkat hingga dua kali lipat!
                            </p>
                          </div>
                        </div>
                      ) : matrixData ? (
                        <div className="space-y-6">
                          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-slate-100 pb-4">
                            <div>
                              <h4 className="font-extrabold text-slate-800 text-xs sm:text-sm uppercase tracking-tight">
                                [FASE {matrixData.fase || "F"}] {matrixData.mataPelajaran || cpSubject || "Mata Pelajaran"}
                              </h4>
                              <p className="text-[10px] text-teal-600 font-extrabold tracking-tight mt-0.5">
                                Program Keahlian: {matrixData.programKeahlian || "Kompetensi Kejuruan SMK"}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={downloadMatrixAsWord}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-705 border border-slate-300 rounded-lg text-[10.5px] font-bold shadow-sm transition cursor-pointer"
                                title="Unduh Matriks CP - TP - IPK"
                              >
                                <Download className="h-3.5 w-3.5 text-slate-500" />
                                Unduh Matriks (.docx)
                              </button>
                              <button
                                type="button"
                                onClick={downloadAtpAsWord}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-705 border border-slate-300 rounded-lg text-[10.5px] font-bold shadow-sm transition cursor-pointer"
                                title="Unduh Alur Tujuan Pembelajaran (ATP)"
                              >
                                <Download className="h-3.5 w-3.5 text-teal-600" />
                                Unduh ATP (.docx)
                              </button>
                              <button
                                type="button"
                                onClick={handlePushToProta}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-gradient-to-r from-teal-600 to-indigo-600 hover:from-teal-700 hover:to-indigo-700 text-white rounded-lg text-[10.5px] font-extrabold shadow-sm transition cursor-pointer"
                              >
                                <Calendar className="h-3.5 w-3.5 text-white" />
                                ⚡ Sinkronkan
                              </button>
                            </div>
                          </div>

                          {/* Beautiful Segmented Tab Switch between Matriks & ATP */}
                          <div className="flex bg-slate-100 p-1 rounded-xl w-fit border border-slate-200/60">
                            <button
                              type="button"
                              onClick={() => setActiveCpTab('matriks')}
                              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                activeCpTab === 'matriks'
                                  ? 'bg-white text-teal-700 shadow-sm'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              📋 Matriks CP-TP-IPK
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveCpTab('atp')}
                              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                activeCpTab === 'atp'
                                  ? 'bg-white text-teal-700 shadow-sm'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              🛣️ Alur Tujuan Pembelajaran (ATP)
                            </button>
                          </div>

                          {activeCpTab === "matriks" ? (
                            /* Dynamic Matrix View with Mendatar Columns - Matching exact PDF style */
                            <div className="space-y-8">
                            {(() => {
                              let globalRowNumber = 0;
                              return matrixData.matriks?.map((mItem: any, elIdx: number) => {
                                return (
                                  <div key={elIdx} className="space-y-4 border border-slate-200/80 bg-slate-50/20 p-5 rounded-2xl shadow-sm">
                                    {/* Centered header block matching the PDF screenshot exactly */}
                                    <div className="text-center space-y-1 py-4 bg-slate-100/60 border border-slate-200/60 rounded-xl">
                                      <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-wider font-sans uppercase">
                                        Capaian Pembelajaran (CP)
                                      </h2>
                                      <div className="text-[12px] sm:text-[13px] font-bold text-slate-800 font-sans uppercase">
                                        Elemen: {mItem.elemen}
                                      </div>
                                      <div className="text-[10px] sm:text-[11px] font-extrabold text-teal-700 font-sans">
                                        Fase {cpFase || matrixData?.fase || "F"} (Kelas {cpClass || matrixData?.tingkatKelas || "XI-XII"} SMK)
                                      </div>
                                    </div>

                                    {/* Responsive table */}
                                    <div className="overflow-x-auto border border-slate-300 rounded-xl bg-white shadow-inner">
                                      <table className="w-full text-left text-xs border-collapse min-w-[950px] font-sans">
                                        <thead>
                                          <tr className="bg-[#3071a9] text-white text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider">
                                            <th className="p-3 text-center w-[5%] border border-slate-300">No</th>
                                            <th className="p-3 w-[26%] border border-slate-300">Capaian Pembelajaran (CP)</th>
                                            <th className="p-3 w-[18%] border border-slate-300">Materi</th>
                                            <th className="p-3 w-[26%] border border-slate-300">Tujuan Pembelajaran (TP)</th>
                                            <th className="p-3 w-[25%] border border-slate-300 font-bold">Indikator Pencapaian Kompetensi (IPK)</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200">
                                          {mItem.tujuanPembelajaran?.map((tpItem: any, tpIdx: number) => {
                                            globalRowNumber++;
                                            const currentRowNumber = globalRowNumber;

                                            return (
                                              <tr key={`${elIdx}-${tpIdx}`} className="hover:bg-slate-50/50 transition">
                                                {/* No */}
                                                <td className="p-3 text-center font-bold text-slate-800 align-top border border-slate-200 w-[5%]">
                                                  {currentRowNumber}
                                                </td>

                                                {/* Capaian Pembelajaran */}
                                                <td className="p-3 align-top border border-slate-200 w-[26%]">
                                                  <textarea
                                                    rows={4}
                                                    className="w-full bg-transparent border-0 hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-teal-500 rounded p-1 text-[11px] text-slate-700 leading-relaxed font-sans focus:outline-none resize-y"
                                                    value={tpItem.cp || mItem.cp || ""}
                                                    onChange={(e) => updateTpField(elIdx, tpIdx, "cp", e.target.value)}
                                                  />
                                                </td>

                                                {/* Materi */}
                                                <td className="p-3 align-top border border-slate-200 w-[18%]">
                                                  <textarea
                                                    rows={4}
                                                    className="w-full bg-transparent border-0 hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-teal-500 rounded p-1 text-[11px] font-bold text-slate-800 leading-normal focus:outline-none resize-y"
                                                    value={tpItem.materi || ""}
                                                    onChange={(e) => updateTpField(elIdx, tpIdx, "materi", e.target.value)}
                                                  />
                                                </td>

                                                {/* Tujuan Pembelajaran (TP) with sub-alignment settings nested inside */}
                                                <td className="p-3 align-top border border-slate-200 w-[26%]">
                                                  <div className="space-y-4">
                                                    <textarea
                                                      rows={4}
                                                      className="w-full bg-transparent border-0 hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-teal-500 rounded p-1 text-[11px] font-semibold text-slate-900 leading-relaxed focus:outline-none resize-y"
                                                      value={tpItem.tp || ""}
                                                      onChange={(e) => updateTpField(elIdx, tpIdx, "tp", e.target.value)}
                                                    />
                                                    
                                                    {/* Compact embedded config strip (for scheduling) */}
                                                    <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-55 rounded-lg border border-slate-150 text-[10px] text-slate-600 font-sans">
                                                      <div className="flex items-center gap-1">
                                                        <span className="text-slate-400 font-bold uppercase text-[8px]">JP:</span>
                                                        <input
                                                          type="number"
                                                          min="1"
                                                          className="w-10 bg-white border border-slate-200 rounded px-1 py-0.5 text-center font-bold text-teal-800 focus:outline-none focus:ring-1 focus:ring-teal-500 font-sans"
                                                          value={tpItem.jp}
                                                          onChange={(e) => updateTpField(elIdx, tpIdx, "jp", parseInt(e.target.value) || 0)}
                                                        />
                                                      </div>
                                                      <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
                                                        <span className="text-slate-400 font-bold uppercase text-[8px]">Sem:</span>
                                                        <select
                                                          className="bg-white border border-slate-200 rounded px-1 py-0.5 text-[9px] font-extrabold text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500"
                                                          value={tpItem.semester}
                                                          onChange={(e) => updateTpField(elIdx, tpIdx, "semester", e.target.value)}
                                                        >
                                                          <option value="Ganjil">Ganjil</option>
                                                          <option value="Genap">Genap</option>
                                                        </select>
                                                      </div>
                                                      <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
                                                        <span className="text-slate-400 font-bold uppercase text-[8px]">Minggu:</span>
                                                        <input
                                                          type="text"
                                                          className="w-16 bg-white border border-slate-200 rounded px-1 py-0.5 text-[9px] font-semibold text-slate-705 focus:outline-none focus:ring-1 focus:ring-teal-500"
                                                          value={tpItem.mingguEfektif}
                                                          onChange={(e) => updateTpField(elIdx, tpIdx, "mingguEfektif", e.target.value)}
                                                        />
                                                      </div>
                                                    </div>
                                                  </div>
                                                </td>

                                                {/* IPK is automatically prefixed with row indexing format */}
                                                <td className="p-3 align-top border border-slate-200 w-[25%]">
                                                  <div className="space-y-1.5 pl-1">
                                                    {tpItem.ipk?.map((ipkStr: string, ipkIdx: number) => {
                                                      const itemNumberId = `${currentRowNumber}.${ipkIdx + 1}`;
                                                      const cleanIpkText = ipkStr ? ipkStr.replace(/^\d+\.\d+\s*/, "") : "";

                                                      return (
                                                        <div key={ipkIdx} className="text-[11px] text-slate-605 flex items-start gap-1 p-0.5 rounded hover:bg-slate-50 transition">
                                                          <span className="text-teal-600 font-extrabold mt-0.5 font-mono select-none text-[10.5px]">
                                                            {itemNumberId}
                                                          </span>
                                                          <input
                                                            type="text"
                                                            className="w-full bg-transparent border-0 rounded px-1 py-0.5 text-[11px] font-sans text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-500 focus:bg-white"
                                                            value={cleanIpkText || ""}
                                                            onChange={(e) => {
                                                              const updatedIpks = [...tpItem.ipk];
                                                              updatedIpks[ipkIdx] = e.target.value;
                                                              updateTpField(elIdx, tpIdx, "ipk", updatedIpks);
                                                            }}
                                                          />
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        ) : (
                          /* Dynamic ATP View - Matching layout of PDF attachment exactly */
                          <div className="space-y-6">
                            <div className="text-center space-y-1 py-5 bg-slate-50 border border-slate-200/85 rounded-2xl shadow-inner font-sans">
                              <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-wider uppercase">
                                ALUR TUJUAN PEMBELAJARAN (ATP)
                              </h2>
                              <div className="text-[12px] sm:text-[13px] font-bold text-slate-850 uppercase">
                                {matrixData.mataPelajaran || cpSubject || "Produktif Kejuruan SMK"} | Fase {cpFase || matrixData?.fase || "F"}
                              </div>
                              <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 font-medium">
                                Kelas {cpClass || matrixData.tingkatKelas || "XI / XII"} SMK | Tahun Ajaran: 1 Tahun (2 Semester)
                              </div>
                              <div className="text-[9.5px] text-teal-700 font-semibold italic max-w-lg mx-auto mt-1 px-4">
                                Prinsip Urutan: Konkret (komponen, pengukuran) ke Abstrak (diagnosis, skema, sistem kontrol)
                              </div>
                            </div>

                            <div className="overflow-x-auto border border-slate-300 rounded-xl bg-white shadow-inner">
                              <table className="w-full text-left text-xs border-collapse min-w-[950px] font-sans">
                                <thead>
                                  <tr className="bg-[#3071a9] text-white text-[10.5px] font-extrabold uppercase tracking-wider">
                                    <th className="p-3 text-center w-[5%] border border-slate-300 bg-[#3071a9] text-white font-black">No</th>
                                    <th className="p-3 text-center w-[8%] border border-slate-300 bg-[#3071a9] text-white">Kelas</th>
                                    <th className="p-3 text-center w-[8%] border border-slate-300 bg-[#3071a9] text-white">Semester</th>
                                    <th className="p-3 w-[22%] border border-slate-300 bg-[#3071a9] text-white">Lingkup Materi</th>
                                    <th className="p-3 w-[27%] border border-slate-300 bg-[#3071a9] text-white">Tujuan Pembelajaran (TP)</th>
                                    <th className="p-3 w-[30%] border border-slate-300 bg-[#3071a9] text-white font-bold">Indikator Pencapaian Kompetensi (IPK)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {(() => {
                                    let atpGlobalRow = 0;
                                    return matrixData.matriks?.flatMap((mItem: any, elIdx: number) => {
                                      return mItem.tujuanPembelajaran?.map((tpItem: any, tpIdx: number) => {
                                        atpGlobalRow++;
                                        const currentRowNumber = atpGlobalRow;
                                        const rowKelas = tpItem.kelas || cpClass || "XI";

                                        return (
                                          <tr key={`atp-${elIdx}-${tpIdx}`} className="hover:bg-slate-50/50 transition">
                                            {/* No */}
                                            <td className="p-3 text-center font-bold text-slate-800 align-top border border-slate-200 w-[5%]">
                                              {currentRowNumber}
                                            </td>

                                            {/* Kelas */}
                                            <td className="p-3 text-center align-top border border-slate-200 w-[8%]">
                                              <select
                                                className="bg-slate-50 hover:bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-extrabold text-[#3071a9] focus:outline-none focus:ring-1 focus:ring-teal-550 cursor-pointer text-center"
                                                value={rowKelas}
                                                onChange={(e) => updateTpField(elIdx, tpIdx, "kelas", e.target.value)}
                                              >
                                                <option value="X">X</option>
                                                <option value="XI">XI</option>
                                                <option value="XII">XII</option>
                                              </select>
                                            </td>

                                            {/* Semester */}
                                            <td className="p-3 text-center align-top border border-slate-200 w-[8%]">
                                              <select
                                                className="bg-slate-50 hover:bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-705 focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer text-center"
                                                value={tpItem.semester}
                                                onChange={(e) => updateTpField(elIdx, tpIdx, "semester", e.target.value)}
                                              >
                                                <option value="Ganjil">1 (Ganjil)</option>
                                                <option value="Genap">2 (Genap)</option>
                                              </select>
                                            </td>

                                            {/* Lingkup Materi */}
                                            <td className="p-3 align-top border border-slate-200 w-[22%]">
                                              <textarea
                                                rows={4}
                                                className="w-full bg-transparent border-0 hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-teal-500 rounded p-1 text-[11px] font-bold text-slate-850 leading-normal focus:outline-none resize-y"
                                                value={tpItem.materi || ""}
                                                onChange={(e) => updateTpField(elIdx, tpIdx, "materi", e.target.value)}
                                              />
                                            </td>

                                            {/* Tujuan Pembelajaran (TP) */}
                                            <td className="p-3 align-top border border-slate-200 w-[27%]">
                                              <div className="space-y-3">
                                                <textarea
                                                  rows={4}
                                                  className="w-full bg-transparent border-0 hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-teal-500 rounded p-1 text-[11px] font-semibold text-slate-900 leading-relaxed focus:outline-none resize-y"
                                                  value={tpItem.tp || ""}
                                                  onChange={(e) => updateTpField(elIdx, tpIdx, "tp", e.target.value)}
                                                />

                                                {/* JP & Efektif weeks nested config strip */}
                                                <div className="flex items-center gap-1.5 p-1 bg-slate-50 border border-slate-150 rounded text-[9px] text-slate-500 font-sans w-fit">
                                                  <span className="font-extrabold text-[8px] uppercase">JP:</span>
                                                  <input
                                                    type="number"
                                                    min="1"
                                                    className="w-10 bg-white border border-slate-200 rounded px-1 py-0.5 text-center font-bold text-teal-800 focus:outline-none"
                                                    value={tpItem.jp}
                                                    onChange={(e) => updateTpField(elIdx, tpIdx, "jp", parseInt(e.target.value) || 0)}
                                                  />
                                                  <span className="border-l border-slate-200 pl-1.5 font-extrabold text-[8px] uppercase">Minggu:</span>
                                                  <input
                                                    type="text"
                                                    className="w-16 bg-white border border-slate-200 rounded px-1 py-0.5 text-[9px] font-semibold text-slate-700 focus:outline-none"
                                                    value={tpItem.mingguEfektif}
                                                    onChange={(e) => updateTpField(elIdx, tpIdx, "mingguEfektif", e.target.value)}
                                                  />
                                                </div>
                                              </div>
                                            </td>

                                            {/* Indikator Pencapaian Kompetensi (IPK) */}
                                            <td className="p-3 align-top border border-slate-200 w-[30%]">
                                              <div className="space-y-1.5">
                                                {tpItem.ipk?.map((ipkStr: string, ipkIdx: number) => {
                                                  const itemNumberId = `${currentRowNumber}.${ipkIdx + 1}`;
                                                  const cleanIpkText = ipkStr ? ipkStr.replace(/^\d+\.\d+\s*/, "") : "";

                                                  return (
                                                    <div key={ipkIdx} className="text-[11px] text-slate-605 flex items-start gap-1 p-0.5 rounded hover:bg-slate-50 transition">
                                                      <span className="text-teal-600 font-extrabold mt-0.5 font-mono select-none text-[10.5px]">
                                                        {itemNumberId}
                                                      </span>
                                                      <input
                                                        type="text"
                                                        className="w-full bg-transparent border-0 rounded px-1 py-0.5 text-[11px] font-sans text-slate-705 focus:outline-none focus:ring-1 focus:ring-teal-500 focus:bg-white"
                                                        value={cleanIpkText || ""}
                                                        onChange={(e) => {
                                                          const updatedIpks = [...tpItem.ipk];
                                                          updatedIpks[ipkIdx] = e.target.value;
                                                          updateTpField(elIdx, tpIdx, "ipk", updatedIpks);
                                                        }}
                                                      />
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      });
                                    });
                                  })()}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                        </div>
                      ) : (
                        <div className="flex-grow flex flex-col items-center justify-center py-16 text-center space-y-4">
                          <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                            <Cpu className="h-6 w-6" />
                          </div>
                          <div>
                            <h4 className="text-slate-700 font-bold text-sm">Matriks CP → TP → IPK Kosong</h4>
                            <p className="text-xs text-slate-400 max-w-sm mt-1 mx-auto">
                              Silakan unggah dokumen PDF Capaian Pembelajaran SMK Anda, isi mata pelajaran, lalu klik breakdown untuk menghasilkan analisis alur pembelajaran riil secara lengkap.
                            </p>
                          </div>
                        </div>
                      )}

                      {matrixData && (
                        <div className="mt-4 pt-4 border-t border-slate-100 text-[10px] text-slate-450 leading-relaxed font-sans block">
                          Setelah yakin dengan hasil breakdown ATP, alokasi JP, semester, serta minggunya, klik <strong>"⚡ Sinkronkan ke Prota & Prosem"</strong> di kanan atas untuk langsung mengirimkan butir-butir perencanaan ini ke tab Program Tahunan & Program Semester sekolah Anda.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Bank Soal (AI) */}
          {activeTab === "soal" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Form Input Soal */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm h-fit">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-2">
                  <Sparkles className="text-amber-500 h-5 w-5" />
                  Bank Soal AI & Import
                </h3>
                <p className="text-xs text-slate-400 mb-4">Gunakan teknologi generative AI untuk merancang kuis pilihan ganda secara otomatis atau import file Word/PDF.</p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Mata Pelajaran</label>
                    <input type="text" readOnly className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" value="Fisika" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Topik Utama Pembahasan</label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500"
                      placeholder="Contoh: Hukum Kepler Gravitasi"
                      value={soalTopic}
                      onChange={(e) => setSoalTopic(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Jumlah Pertanyaan</label>
                    <select
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                      value={soalCount}
                      onChange={(e) => setSoalCount(parseInt(e.target.value))}
                    >
                      <option value="3">3 Soal Pilihan Ganda</option>
                      <option value="5">5 Soal Pilihan Ganda</option>
                      <option value="10">10 Soal Pilihan Ganda</option>
                    </select>
                  </div>

                  <button
                    onClick={handleGenerateSoal}
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold leading-6 transition shadow-md disabled:bg-indigo-300"
                  >
                    <Sparkles className="h-4 w-4" />
                    {loading ? "Membuka Jawaban..." : "Generate Soal AI (JSON)"}
                  </button>

                  <div className="border-t border-slate-100 pt-4 mt-4">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center justify-between">
                      <span>Import Soal (Word, PDF, PPT)</span>
                      <span className="text-[10px] text-indigo-600 font-semibold bg-indigo-50 px-2 py-0.5 rounded">Simulated</span>
                    </label>
                    <label className="w-full flex flex-col items-center justify-center py-4 px-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-dashed border-slate-300 cursor-pointer transition">
                      <Upload className="h-6 w-6 text-slate-400 mb-1" />
                      <span className="text-[10px] text-slate-500 font-semibold">Tarik & Lepas atau Klik untuk Memilih</span>
                      <input type="file" accept=".doc,.docx,.pdf,.ppt,.pptx" className="hidden" onChange={handleImportDocSimulate} />
                    </label>
                    {importFeedback && (
                      <p className="text-[10px] text-teal-600 font-semibold mt-2">{importFeedback}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Soal Rerender List */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm min-h-[400px] flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-slate-800 text-sm">Daftar Pertanyaan Terpilih</h3>
                    {generatedQuestions.length > 0 && (
                      <button
                        onClick={handleSaveBankSoal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan Bank Soal Ini
                      </button>
                    )}
                  </div>

                  {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 space-y-3">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div>
                      <p className="text-xs text-slate-500 font-semibold">Gemini sedang menyusun soal-soal berstandar nasional kementerian...</p>
                    </div>
                  ) : generatedQuestions.length > 0 ? (
                    <div className="space-y-4 max-h-[450px] overflow-y-auto pr-1">
                      {generatedQuestions.map((q, idx) => (
                        <div key={idx} className="bg-slate-50 border border-slate-150 p-4 rounded-xl text-xs space-y-2">
                          <p className="font-bold text-slate-800">Q{idx + 1}. {q.question}</p>
                          <div className="grid grid-cols-2 gap-2 text-slate-600">
                            <span className={`p-2 rounded ${q.answer === "A" ? "bg-emerald-50 text-emerald-800 font-semibold" : ""}`}>A: {q.optionA}</span>
                            <span className={`p-2 rounded ${q.answer === "B" ? "bg-emerald-50 text-emerald-800 font-semibold" : ""}`}>B: {q.optionB}</span>
                            <span className={`p-2 rounded ${q.answer === "C" ? "bg-emerald-50 text-emerald-800 font-semibold" : ""}`}>C: {q.optionC}</span>
                            <span className={`p-2 rounded ${q.answer === "D" ? "bg-emerald-50 text-emerald-800 font-semibold" : ""}`}>D: {q.optionD}</span>
                          </div>
                          <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-400">
                            <span>Sesuai dengan kurikulum Merdeka</span>
                            <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">KUNCI JAWABAN: {q.answer}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-24 text-slate-400 text-center">
                      <BookOpen className="h-12 w-12 mb-2 text-slate-300" />
                      <p className="text-xs">Belum ada butir soal termuat.</p>
                      <p className="text-[10px] text-slate-400 max-w-sm mt-1">Gunakan panel kiri untuk mendesain butir soal baru atau mengimpor file bank soal Anda.</p>
                    </div>
                  )}
                </div>

                {/* History of Saved Question Banks */}
                <div className="border-t border-slate-100 pt-4 mt-6">
                  <h4 className="font-bold text-slate-700 text-[11px] mb-2">Butir Kumpulan Bank Soal Anda:</h4>
                  <div className="flex flex-wrap gap-2">
                    {savedBanks.length === 0 ? (
                      <span className="text-[10px] text-slate-400 italic">Belum ada bank soal tersimpan.</span>
                    ) : (
                      savedBanks.map((item, idx) => (
                        <div
                          key={item.id}
                          className="bg-amber-50 hover:bg-amber-100 border border-amber-100 px-3 py-1.5 rounded-lg text-[10px] font-semibold text-amber-800 cursor-pointer flex items-center gap-1 transition"
                          onClick={() => setGeneratedQuestions(item.questions)}
                        >
                          <FileText className="h-3.5 w-3.5 text-amber-500" />
                          Kumpulan Bank Soal #{idx + 1} ({item.questions.length} Butir PG)
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* Tab 4: Program Tahunan (PROTA) & Program Semester (PROSEM) */}
          {activeTab === "prota" && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <Calendar className="text-indigo-600 h-5 w-5" />
                    Program Tahunan (PROTA) & Program Semester (PROSEM)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Definisikan alokasi Jam Pelajaran (JP) dan persebaran per minggu untuk memenuhi ketetapan silabus.</p>
                </div>
                <button
                  onClick={() => {
                    const newComp = prompt("Masukkan materi kompetensi utama:");
                    const newJp = prompt("Masukkan alokasi jam mengajar (JP):");
                    if (newComp && newJp) {
                      setProtaList([...protaList, { kompetensi: newComp, jp: parseInt(newJp) || 12, semester: "Ganjil" }]);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-100 rounded-lg"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Kompetensi Baru
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] font-semibold uppercase">
                      <th className="py-3 px-6">Kompetensi Utama / Bab Pembelajaran</th>
                      <th className="py-3 px-6 text-center">Alokasi Waktu (JP)</th>
                      <th className="py-3 px-6 text-center">Perspektif Semester</th>
                      <th className="py-3 px-6 text-center">Rencana Lokasi Minggu Efektif (Prosem)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {protaList.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-3.5 px-6 font-semibold text-slate-800">{item.kompetensi}</td>
                        <td className="py-3.5 px-6 text-center font-bold text-indigo-600">{item.jp} JP</td>
                        <td className="py-3.5 px-6 text-center">
                          <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold">{item.semester}</span>
                        </td>
                        <td className="py-3.5 px-6 text-center text-slate-400 font-sans">
                          {idx === 0 ? "Minggu 1 s/d 4 (Efektif)" : idx === 1 ? "Minggu 5 s/d 10 (Efektif)" : "Minggu 11 s/d 20 (Efektif)"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 5: Input & Analisis Nilai */}
          {activeTab === "nilai" && (
            <div className="space-y-6">
              
              {/* Grading table matrix */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-slate-100 pb-4 mb-4">
                  <div>
                    <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                      <FileSpreadsheet className="text-emerald-600 h-5 w-5" />
                      Lembar Masukan Nilai Siswa (Mata Pelajaran Fisika)
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">Masukkan nilai tugas harian, nilai mingguan, UTS, dan UAS/ASAJ. Data otomatis terhubung ke rekapitulasi wali kelas.</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleExportGradesToExcel}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-100 rounded-lg shadow-sm"
                    >
                      <Download className="h-4 w-4" />
                      Export Rekap Nilai ke Excel
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-3 px-4 font-sans">Nama</th>
                        <th className="py-3 px-4 font-sans text-center">Harian 1</th>
                        <th className="py-3 px-4 font-sans text-center">Harian 2</th>
                        <th className="py-3 px-4 font-sans text-center">Harian 3</th>
                        <th className="py-3 px-4 font-sans text-center">Mingguan 1</th>
                        <th className="py-3 px-4 font-sans text-center">Mingguan 2</th>
                        <th className="py-3 px-4 font-sans text-center">UTS</th>
                        <th className="py-3 px-4 font-sans text-center">UAS / ASAJ</th>
                        <th className="py-3 px-4 font-sans text-center">Rapor Akhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150 text-slate-700 text-xs">
                      {students.map(st => {
                        const gd = grades.find(g => g.studentId === st.id && g.subject === "Fisika");

                        const h1 = gd?.harian?.[0] || 0;
                        const h2 = gd?.harian?.[1] || 0;
                        const h3 = gd?.harian?.[2] || 0;
                        const m1 = gd?.mingguan?.[0] || 0;
                        const m2 = gd?.mingguan?.[1] || 0;
                        const uts = gd?.uts || 0;
                        const uas = gd?.uas || 0;

                        const harianAvg = (h1 + h2 + h3) / 3;
                        const mingguanAvg = (m1 + m2) / 2;
                        const finalScore = Math.round((harianAvg * 0.3) + (mingguanAvg * 0.2) + (uts * 0.25) + (uas * 0.25));

                        return (
                          <tr key={st.id} className="hover:bg-slate-50/50">
                            <td className="py-3 px-4 font-bold text-slate-900">{st.nama}</td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`h1-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800"
                                value={h1}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "harian", 0, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`h2-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800"
                                value={h2}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "harian", 1, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`h3-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800"
                                value={h3}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "harian", 2, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`m1-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800"
                                value={m1}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "mingguan", 0, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`m2-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800"
                                value={m2}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "mingguan", 1, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`uts-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800 font-semibold"
                                value={uts}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "uts", 0, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center">
                              <input
                                type="number" min="0" max="100" id={`uas-${st.id}`}
                                className="w-12 text-center border border-slate-200 rounded p-1 bg-slate-50 text-xs text-slate-800 font-semibold"
                                value={uas}
                                onChange={(e) => handleUpdateGrade(st.id, st.nama, "uas", 0, parseInt(e.target.value) || 0)}
                              />
                            </td>
                            <td className="py-3 px-4 text-center font-bold">
                              <span className={`px-2 py-1 rounded ${finalScore >= 75 ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800 animate-pulse"}`}>
                                {finalScore}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Analytical graph layout using Recharts */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5 mb-2">
                  <BarChart4 className="text-teal-600 h-5 w-5" />
                  Grafik Analitik Monitor Perkembangan & Performa Akademik Siswa
                </h3>
                <p className="text-xs text-slate-400 mb-6">Grafik ini memantau Nilai Akhir Rapor Siswa dibandingkan dengan KKM (Kriteria Ketuntasan Minimal = 75). Identifikasi siswa yang membutuhkan remedial.</p>

                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="nilai_akhir" name="Nilai Akhir Rapor" fill="#0d9488" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="uts" name="Nilai UTS" fill="#a855f7" opacity={0.7} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="uas" name="Nilai UAS / ASAJ" fill="#f43f5e" opacity={0.6} radius={[4, 4, 0, 0]} />
                      <ReferenceLine y={75} stroke="#e11d48" strokeDasharray="5 5" label={{ value: "Batas KKM (75)", fill: "#e11d48", fontSize: 10, position: "top" }} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>
          )}

        </div>

      </div>

      {showScheduleSettings && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-slate-900 px-6 py-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-sm tracking-wide flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-teal-400" />
                Pengaturan Jadwal Mengajar
              </h3>
              <button onClick={() => setShowScheduleSettings(false)} className="text-slate-400 hover:text-white font-bold">
                ✕
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Form Input Schedule */}
              <form onSubmit={handleAddSchedule} className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-tight">Tambah Jadwal Baru</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Hari</label>
                    <select
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      value={formDay}
                      onChange={(e: any) => setFormDay(e.target.value)}
                    >
                      <option value="SENIN">SENIN</option>
                      <option value="SELASA">SELASA</option>
                      <option value="RABU">RABU</option>
                      <option value="KAMIS">KAMIS</option>
                      <option value="JUMAT">JUMAT</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kelas</label>
                    <select
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                      value={formClass}
                      onChange={(e) => setFormClass(e.target.value)}
                    >
                      {classList.map(cl => (
                        <option key={cl} value={cl}>{cl}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mata Pelajaran</label>
                  <select
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                  >
                    {dbSubjects.length === 0 ? (
                      <option value="">-- Hubungi Admin untuk Isian Mapel --</option>
                    ) : (
                      dbSubjects.map(sub => (
                        <option key={sub.id} value={sub.name}>{sub.name}</option>
                      ))
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mulai Jam Ke</label>
                    <select
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      value={formStartHour}
                      onChange={(e) => setFormStartHour(Number(e.target.value))}
                    >
                      {jamSlots.map(slot => (
                        <option key={slot.jam} value={slot.jam}>Jam ke {slot.jam} ({slot.start}-{slot.end})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Sampai Jam Ke</label>
                    <select
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      value={formEndHour}
                      onChange={(e) => setFormEndHour(Number(e.target.value))}
                    >
                      {jamSlots.filter(s => s.jam >= formStartHour).map(slot => (
                        <option key={slot.jam} value={slot.jam}>Jam ke {slot.jam} ({slot.start}-{slot.end})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 shadow transition"
                  >
                    Tambahkan Jadwal
                  </button>
                </div>
              </form>

              {/* List of Existing Schedules */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-tight border-b border-slate-100 pb-1">Jadwal Aktif Anda</h4>
                {teacherSchedules.length === 0 ? (
                  <p className="text-slate-400 text-xs text-center py-6">Belum ada jadwal mengajar yang diinputkan.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                    {teacherSchedules.map((sched) => {
                      const startingSlot = jamSlots.find(j => j.jam === sched.startHour);
                      const endingSlot = jamSlots.find(j => j.jam === sched.endHour);
                      return (
                        <div key={sched.id} className="flex items-center justify-between p-3 bg-indigo-50/50 border border-indigo-100/80 rounded-xl text-xs text-slate-700">
                          <div>
                            <span className="bg-slate-900 text-white font-mono px-2 py-0.5 rounded text-[10px] font-bold mr-2">{sched.day}</span>
                            <span className="font-semibold text-slate-900 mr-2">{sched.kelas}</span>
                            <span className="text-indigo-800 font-bold">{sched.subject}</span>
                            <p className="text-[10px] text-slate-500 mt-1">
                              Jam ke {sched.startHour} - {sched.endHour} ({startingSlot?.start} - {endingSlot?.end})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              if (window.confirm("Hapus jadwal ini?")) {
                                try {
                                  await deleteDoc(doc(db, "teacher_schedules", sched.id));
                                } catch (e) {
                                  alert("Gagal menghapus jadwal.");
                                }
                              }
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded bg-white border border-rose-100 transition shadow-sm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-50 px-6 py-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowScheduleSettings(false)}
                className="px-4 py-2 border border-slate-200 bg-white text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 shadow-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {customAlert && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-200">
            <div className={`px-6 py-4 flex items-center gap-2.5 text-white ${
              customAlert.type === 'error' ? 'bg-rose-600' : customAlert.type === 'warning' ? 'bg-amber-500' : 'bg-teal-600'
            }`}>
              <span className="text-lg font-bold">
                {customAlert.type === 'error' ? '⚠️' : customAlert.type === 'warning' ? '🔔' : '✓'}
              </span>
              <h3 className="font-bold text-sm tracking-wide">
                {customAlert.title}
              </h3>
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-600 leading-relaxed font-semibold whitespace-pre-wrap">
                {customAlert.message}
              </p>
            </div>
            <div className="bg-slate-50 px-6 py-4 flex justify-end">
              <button
                type="button"
                onClick={() => setCustomAlert(null)}
                className={`px-4 py-2 text-white text-xs font-bold rounded-lg shadow-sm transition ${
                  customAlert.type === 'error' ? 'bg-rose-600 hover:bg-rose-700' : customAlert.type === 'warning' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-teal-600 hover:bg-teal-700'
                }`}
              >
                Dipahami
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
