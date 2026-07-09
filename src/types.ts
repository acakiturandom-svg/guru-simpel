/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Student {
  id: string; // usually same as NIS or Firebase user UID
  nama: string;
  nis: string;
  kelas: string;
  jurusan: string;
  username: string;
  password: string;
  sppStatus: "Lunas" | "Belum Bayar";
  sppAmount: number;
  ranking?: number;
  achievements?: string[]; // e.g. ["Juara 1 Lomba Pidato", "Siswa Terbaik Semester 1"]
}

export interface Teacher {
  id: string; // teacher username or UID
  nama: string;
  mataPelajaran: string;
  jadwalMengajar: string; // e.g., "Senin 08:00 - 10:00"
  username: string;
  password: string;
}

export interface Homeroom {
  id: string; // kelas (e.g. "X RPL 1")
  namaWali: string;
  kelas: string;
}

export interface BK {
  id: string; // kelas or bk ID
  namaBK: string;
  kelas: string; // PENDAMPINGAN KELAS/TINGKAT
  username?: string;
  password?: string;
}

export interface PiketTeacher {
  id: string;
  nama: string;
  username: string;
  password: string;
}

export interface Attendance {
  id: string;
  studentId: string;
  studentName: string;
  kelas: string;
  date: string; // YYYY-MM-DD
  status: "Hadir" | "Sakit" | "Izin" | "Alpa" | "Terlambat";
  teacherName: string; // Name of teacher logging it
  type: "Guru Mapel" | "Guru Piket";
}

export interface Grade {
  id: string; // studentId_subject
  studentId: string;
  studentName: string;
  subject: string;
  harian: number[];    // list of assignment grades
  mingguan: number[];  // list of weekly quiz grades
  uts: number;         // Midterm exam grade
  uas: number;         // Final exam / ASAJ grade
  updatedAt: string;
}

export interface TeachingJournal {
  id: string;
  teacherId: string;
  teacherName: string;
  subject: string;
  kelas: string;
  date: string; // YYYY-MM-DD
  materi: string;
}

export interface RPPMod {
  id: string;
  teacherId: string;
  title: string;
  content: string; // Markdown AI-generated lesson plan
  createdAt: string;
}

export interface Question {
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  answer: "A" | "B" | "C" | "D";
}

export interface QuestionBank {
  id: string;
  teacherId: string;
  subject: string;
  questions: Question[];
  createdAt: string;
}

export interface BKProblem {
  id: string;
  studentId: string;
  studentName: string;
  kelas: string;
  jurusan: string;
  problemDescription: string;
  createdAt: string;
}

export interface PicketTeacherAbsence {
  teacherName: string;
  status: "Alpa" | "Izin" | "Sakit";
}

export interface PicketStudentAbsence {
  studentId: string;
  studentName: string;
  status: "Alpa" | "Izin" | "Sakit" | "Terlambat";
}

export interface PicketTeacherTask {
  teacherName: string;
  taskTitle: string;
  kelas: string;
  teachingHours: string;
}

export interface PicketRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: "teacher_absence" | "student_picket_attendance" | "teacher_task";
  data: any; // PicketTeacherAbsence | PicketStudentAbsence | PicketTeacherTask
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  date: string;
}

export interface RealtimeNotification {
  id: string;
  title: string;
  message: string;
  date: string;
  type: "grade_update" | "student_absence";
  studentId: string;
}

export interface SubjectItem {
  id: string;
  name: string;
}

export interface ClassItem {
  id: string;
  name: string;
}

export interface TeacherSchedule {
  id: string;
  teacherId: string;
  day: "SENIN" | "SELASA" | "RABU" | "KAMIS" | "JUMAT";
  startHour: number; // 1 to 11
  endHour: number;   // 1 to 11
  subject: string;
  kelas: string;
}

