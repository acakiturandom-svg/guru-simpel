/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { collection, getDocs, writeBatch, doc } from "firebase/firestore";
import { db } from "./firebase";

export async function bootstrapDatabaseIfEmpty() {
  if (localStorage.getItem("siakad_bootstrap_seeded_v1") === "true") {
    console.log("SIAKAD Bootstrap: Database already seeded in persistent offline cache.");
    return;
  }

  let shouldSeed = false;

  try {
    const studentsCol = collection(db, "students");
    
    // Attempt a fast 1500ms check to see if server is online.
    // If it takes longer/fails, we assume we are offline and proceed to seed the local persistent cache!
    const snapshot = await Promise.race([
      getDocs(studentsCol),
      new Promise<any>((_, reject) => setTimeout(() => reject(new Error("Timeout")), 1500))
    ]);

    if (!snapshot.empty) {
      console.log("SIAKAD Bootstrap: Database already populated with cloud state data. Syncing local check.");
      localStorage.setItem("siakad_bootstrap_seeded_v1", "true");
      return;
    }
    
    shouldSeed = true;
  } catch (err) {
    console.warn("SIAKAD Bootstrap: Cloud unreachable or connection timed out. Seeding local persistent cache for offline play...", err);
    shouldSeed = true;
  }

  if (!shouldSeed) return;

  try {
    console.log("Seeding initial administrator and teacher database...");
    const batch = writeBatch(db);

    // 1. Seed Students
    const initialStudents = [
      {
        id: "1001",
        nama: "Andi Wijaya",
        nis: "1001",
        kelas: "X RPL 1",
        jurusan: "Rekayasa Perangkat Lunak",
        username: "siswa1",
        password: "password123",
        sppStatus: "Belum Bayar",
        sppAmount: 250000,
        ranking: 3,
        achievements: ["Juara 3 Kompetisi Web Design Provinsi"]
      },
      {
        id: "1002",
        nama: "Budi Setiawan",
        nis: "1002",
        kelas: "X RPL 1",
        jurusan: "Rekayasa Perangkat Lunak",
        username: "siswa2",
        password: "password123",
        sppStatus: "Lunas",
        sppAmount: 0,
        ranking: 1,
        achievements: ["Juara I Olimpiade Matematika Nasional", "Siswa Teladan"]
      },
      {
        id: "1003",
        nama: "Citra Lestari",
        nis: "X-RPL-1003",
        kelas: "X RPL 1",
        jurusan: "Rekayasa Perangkat Lunak",
        username: "siswa3",
        password: "password123",
        sppStatus: "Lunas",
        sppAmount: 0,
        ranking: 2,
        achievements: []
      },
      {
        id: "1004",
        nama: "Dian Pratama",
        nis: "1004",
        kelas: "X MM 1",
        jurusan: "Multimedia",
        username: "siswa4",
        password: "password123",
        sppStatus: "Belum Bayar",
        sppAmount: 250000,
        ranking: 5,
        achievements: []
      },
      {
        id: "1005",
        nama: "Elisa Melani",
        nis: "1005",
        kelas: "X MM 1",
        jurusan: "Multimedia",
        username: "siswa5",
        password: "password123",
        sppStatus: "Lunas",
        sppAmount: 0,
        ranking: 4,
        achievements: ["Peserta Paskibraka Kabupaten"]
      }
    ];

    initialStudents.forEach(st => {
      const docRef = doc(db, "students", st.id);
      batch.set(docRef, st);
    });

    // 2. Seed Subject Teachers (Guru Mapel)
    // Ahmad Fauzi teaches Physics (Fisika) AND is the Wali Kelas for "X RPL 1".
    // Diana Putri teaches Mathematics (Matematika) but is NOT a Wali Kelas.
    const initialTeachers = [
      {
        id: "guru1",
        nama: "Ahmad Fauzi, S.Pd.",
        mataPelajaran: "Fisika",
        jadwalMengajar: "Senin 08:00 - 10:00 & Rabu 10:30 - 12:00",
        username: "guru1",
        password: "password123"
      },
      {
        id: "guru2",
        nama: "Diana Putri, M.Pd.",
        mataPelajaran: "Matematika",
        jadwalMengajar: "Selasa 07:30 - 09:30",
        username: "guru2",
        password: "password123"
      }
    ];

    initialTeachers.forEach(t => {
      const docRef = doc(db, "teachers", t.id);
      batch.set(docRef, t);
    });

    // 3. Seed Homerooms (Wali Kelas) - Ahmad Fauzi matches "X RPL 1"
    const initialHomerooms = [
      {
        id: "X RPL 1",
        namaWali: "Ahmad Fauzi, S.Pd.",
        kelas: "X RPL 1"
      }
    ];

    initialHomerooms.forEach(wk => {
      const docRef = doc(db, "homerooms", wk.id);
      batch.set(docRef, wk);
    });

    // 4. Seed BK
    const initialBK = [
      {
        id: "bk1",
        namaBK: "Hadi Santoso, S.Psi.",
        kelas: "Mendukung Semua Kelas",
        username: "bk1",
        password: "password123"
      }
    ];

    initialBK.forEach(bk => {
      const docRef = doc(db, "bks", bk.id);
      batch.set(docRef, bk);
    });

    // 4.1 Seed Piket
    const initialPiket = [
      {
        id: "piket1",
        nama: "Guru Piket Harian",
        username: "piket1",
        password: "password123"
      }
    ];

    initialPiket.forEach(pk => {
      const docRef = doc(db, "pikets", pk.id);
      batch.set(docRef, pk);
    });

    // Give counseling teacher a custom user collection entry or handle in UI
    // To allow login, let's create a bk_users reference or we check username === "bk1" in UI

    // 5. Seed initial attendance logs (Absensi)
    const initialAttendances = [
      {
        id: "a_1",
        studentId: "1001",
        studentName: "Andi Wijaya",
        kelas: "X RPL 1",
        date: "2026-05-24",
        status: "Hadir",
        teacherName: "Ahmad Fauzi, S.Pd.",
        type: "Guru Mapel"
      },
      {
        id: "a_2",
        studentId: "1002",
        studentName: "Budi Setiawan",
        kelas: "X RPL 1",
        date: "2026-05-24",
        status: "Terlambat",
        teacherName: "Ahmad Fauzi, S.Pd.",
        type: "Guru Mapel"
      },
      {
        id: "a_3",
        studentId: "1003",
        studentName: "Citra Lestari",
        kelas: "X RPL 1",
        date: "2026-05-24",
        status: "Sakit",
        teacherName: "Ahmad Fauzi, S.Pd.",
        type: "Guru Mapel"
      }
    ];

    initialAttendances.forEach(att => {
      const docRef = doc(db, "attendances", att.id);
      batch.set(docRef, att);
    });

    // 6. Seed initial grades
    const initialGrades = [
      {
        id: "1001_Fisika",
        studentId: "1001",
        studentName: "Andi Wijaya",
        subject: "Fisika",
        harian: [80, 85, 75],
        mingguan: [78, 82],
        uts: 82,
        uas: 85,
        updatedAt: "2026-05-24T12:00:00Z"
      },
      {
        id: "1002_Fisika",
        studentId: "1002",
        studentName: "Budi Setiawan",
        subject: "Fisika",
        harian: [95, 98, 90],
        mingguan: [92, 95],
        uts: 95,
        uas: 98,
        updatedAt: "2026-05-24T12:00:00Z"
      },
      {
        id: "1001_Matematika",
        studentId: "1001",
        studentName: "Andi Wijaya",
        subject: "Matematika",
        harian: [70, 72, 75],
        mingguan: [68, 70],
        uts: 72,
        uas: 74,
        updatedAt: "2026-05-24T12:00:00Z"
      },
      {
        id: "1002_Matematika",
        studentId: "1002",
        studentName: "Budi Setiawan",
        subject: "Matematika",
        harian: [95, 100, 96],
        mingguan: [98, 95],
        uts: 98,
        uas: 99,
        updatedAt: "2026-05-24T12:00:00Z"
      }
    ];

    initialGrades.forEach(g => {
      const docRef = doc(db, "grades", g.id);
      batch.set(docRef, g);
    });

    // 7. BK Problems
    const initialBKProblems = [
      {
        id: "bkp_1",
        studentId: "1001",
        studentName: "Andi Wijaya",
        kelas: "X RPL 1",
        jurusan: "Rekayasa Perangkat Lunak",
        problemDescription: "Sering mengantuk di kelas pada jam pelajaran pertama, setelah dipantau sering tidur larut malam.",
        createdAt: "2026-05-23T10:00:00Z"
      }
    ];

    initialBKProblems.forEach(pr => {
      const docRef = doc(db, "bk_problems", pr.id);
      batch.set(docRef, pr);
    });

    // 8. School announcements
    const initialAnnouncements = [
      {
        id: "ann_1",
        title: "Penilaian Akhir Semester (ASAJ) Tahun Pelajaran 2025/2026",
        content: "Diberitahukan kepada seluruh siswa kelas X, XI, dan XII bahwa Penilaian Akhir Semester (ASAJ) akan dilaksanakan mulai tanggal 1-10 Juni 2026. Persiapkan diri Anda dengan maksimal dan pastikan administrasi SPP telah lunas.",
        date: "2026-05-24"
      },
      {
        id: "ann_2",
        title: "Lomba Pentas Seni & Kreativitas Siswa",
        content: "Akan diadakan pentas seni akhir tahun pelajaran pada pertengahan bulan Juni. Silakan daftarkan kelas Anda ke pengurus OSIS paling lambat tanggal 30 Mei 2026.",
        date: "2026-05-21"
      }
    ];

    initialAnnouncements.forEach(ann => {
      const docRef = doc(db, "announcements", ann.id);
      batch.set(docRef, ann);
    });

    await batch.commit();
    console.log("Database seeded successfully with initial administration sets.");
    localStorage.setItem("siakad_bootstrap_seeded_v1", "true");
  } catch (error) {
    console.error("Error committing database seed: ", error);
  }
}
