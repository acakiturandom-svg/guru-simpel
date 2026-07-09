/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { Agent, setGlobalDispatcher } from "undici";

dotenv.config();

// Configure undici Agent to increase native fetch timeouts for long-running Gemini generation steps
const undiciAgent = new Agent({
  headersTimeout: 300000, // 5 minutes (300,000 ms)
  bodyTimeout: 300000,
  connectTimeout: 120000, // 2 minutes
});
setGlobalDispatcher(undiciAgent);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));

// Initialize Gemini Client
const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({
  apiKey: apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
    timeout: 300000, // 5 minutes
  },
});

function getFriendlyErrorMessage(error: any): string {
  const errMsg = String(error?.message || error || "");
  console.error("Gemini API detailed error:", error);
  
  if (errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("RESOURCE_EXHAUSTED") || error?.status === 429) {
    return "Batas kuota harian atau menit API Gemini Anda telah habis (Error 429: RESOURCE_EXHAUSTED). Silakan tunggu beberapa saat atau hubungi administrator untuk meningkatkan plan kuota.";
  }
  if (errMsg.includes("API key not valid") || errMsg.includes("invalid key") || errMsg.includes("API_KEY")) {
    return "Kunci API Gemini tidak valid atau tidak terbaca di server. Silakan hubungi admin atau perbaiki konfigurasi GEMINI_API_KEY.";
  }
  return errMsg || "Terjadi kesalahan internal pada layanan AI Gemini.";
}

// Helper to call generateContent with retry and exponential backoff
async function generateContentWithRetry(params: any, maxRetries = 3, initialDelay = 1000): Promise<any> {
  let lastError: any = null;
  let delay = initialDelay;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (error: any) {
      lastError = error;
      const errorMsg = String(error?.message || error || "");
      const isTransient = errorMsg.includes("503") || 
                          errorMsg.includes("high demand") || 
                          errorMsg.includes("UNAVAILABLE") ||
                          errorMsg.includes("fetch failed") ||
                          errorMsg.includes("timeout") ||
                          errorMsg.includes("HeadersTimeoutError");
                          
      if (isTransient && attempt < maxRetries) {
        console.warn(`[Gemini API] Attempt ${attempt} failed with transient error: ${errorMsg}. Retrying in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay *= 2; // Exponential backoff
      } else {
        throw error;
      }
    }
  }
  throw lastError;
}

// API endpoint to generate RPP / Modul Ajar
app.post("/api/gemini/generate-rpp", async (req, res) => {
  const { kelas, subject, topik, tambahan } = req.body;

  if (!kelas || !subject || !topik) {
    res.status(400).json({ error: "Missing required fields (kelas, subject, topik)" });
    return;
  }

  try {
    const prompt = `Buatkan Perencanaan Pembelajaran Mendalam (RPP atau Modul Ajar) yang menerapkan Kurikulum dengan Pendekatan DEEP LEARNING (pembelajaran mendalam, meningkatkan nalar kritis, kognitif tingkat tinggi/HOTS, student-centered, dan transfer pemahaman konseptual yang mendalam).

DETAIL PEMBELAJARAN TARGET:
- Sekolah / Satuan Pendidikan: SMK YPT 2 Purbalingga
- Kelas / Semester: ${kelas} / Ganjil
- Mata Pelajaran: ${subject}
- Materi / Topik Pembelajaran Pokok: ${topik}
- Keterangan Khusus / Kebutuhan Tambahan: ${tambahan || "Tidak ada"}

Kamu harus menghasilkan data terstruktur berstandar nasional Kurikulum Deep Learning yang memenuhi elemen-elemen berikut secara lengkap dan mendalam (JANGAN gunakan teks placeholder kosong, jabarkan sedetail mungkin dengan penulisan bermutu tinggi bahasa Indonesia agar guru bisa menggunakannya secara riil):

1. SEKOLAH: "SMK YPT 2 Purbalingga" (atau sesuaikan)
2. NAMA GURU: "Rubi Hartanto, S.T." (atau sesuaikan)
3. MATERI: ${topik}
4. MATA PELAJARAN: ${subject}
5. KELAS / SEMESTER: ${kelas} / Ganjil
6. ALOKASI WAKTU: "2 JP (2 x 45 Menit)" atau durasi sesi yang realistis

IDENTIFIKASI:
- Peserta Didik: Karakteristik, prasyarat, kesiapan, dan profil kemandirian murid untuk mempelajari topik tersebut secara mendalam.
- Materi Pelajaran Detail: Uraian substansi konsep esensial materi pokok ini secara teknis mendalam.
- Dimensi Profil Lulusan (DPL) Active: Pilih indeks berupa angka antara 1 sampai 8 yang relevan dan aktif pada pembelajaran ini, dari daftar berikut:
  1 = Keimanan dan ketakwaan terhadap Tuhan Yang Maha Esa (DPL 1)
  2 = Kewargaan (DPL 2)
  3 = Penalaran Kritis (DPL 3)
  4 = Kreativitas (DPL 4)
  5 = Kolaborasi (DPL 5)
  6 = Kemandirian (DPL 6)
  7 = Kesehatan (DPL 7)
  8 = Komunikasi (DPL 8)
  Pilih minimal 2-4 nomor indeks yang paling relevan lalu jadikan sebuah array of integers (misal: [1, 3, 4, 8]).
- Capaian Pembelajaran: Target capaian kompetensi dasar/elemen kurikulum yang disasar.

DESAIN PEMBELAJARAN:
- Lintas Disiplin Ilmu: Keterkaitan materi ini dengan disiplin ilmu lainnya, misal: matematika, kewirausahaan, IPA, keselamatan kerja.
- Tujuan Pembelajaran: Tujuan kognitif tingkat tinggi (HOTS) menganalisis, memecahkan masalah, dan mengkreasi secara mendalam.
- Topik Pembelajaran: Rincian topik inti.
- Praktik Pedagogis: Strategi guru memandu (Socratic questioning, inquiry-based learning, eksperimen dll).
- Kemitraan Pembelajaran: Kemitraan dengan wali murid, industri, atau masyarakat sekitar terkait topik ini.
- Lingkungan Pembelajaran: Penataan ruang kelas/lab praktek agar kondusif untuk kolaborasi mendalam.
- Pemanfaatan Digital: Alat digital, modul online, aplikasi simulasi, dsb.
- Awal: Deskripsi interaktif langkah apersepsi, kuis pemantik minat murid, dan penyampaian tantangan nyata di awal pembelajaran.

PENGALAMAN BELAJAR (Langkah Inti & Penutup):
- Memahami: Sesi di mana siswa menganalisis konsep dan mencari makna tersembunyi (investigasi, eksplorasi).
- Mengaplikasi: Sesi di mana siswa memecahkan masalah riil atau melakukan hands-on praktek menggunakan konsep.
- Merefleksi: Sesi refleksi batin, menyadari kesalahan/pembenahan konsep, merumuskan apa yang mereka pelajari secara mendalam.
- Penutup: Strategi penyimpulan bersama, penguatan emosional, feedback konstruktif, dan perencanaan sesinya berikutnya.

ASESMEN PEMBELAJARAN:
- Asesmen Awal: Metode mengukur kesiapan awal murid (kuis diagnostik singkat).
- Asesmen Proses: Metode memantau keaktifan nalar kritis dan kolaborasi selama pembelajaran (observasi, peer feedback, pertanyaan reflektif).
- Asesmen Akhir: Metode penilaian autentik HOTS (studi kasus mendalam, unjuk kerja praktek atau portofolio unjuk nalar).`;

    const response = await generateContentWithRetry({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sekolah: { type: Type.STRING },
            namaGuru: { type: Type.STRING },
            materi: { type: Type.STRING },
            mataPelajaran: { type: Type.STRING },
            kelasSemester: { type: Type.STRING },
            alokasiWaktu: { type: Type.STRING },
            identifikasi: {
              type: Type.OBJECT,
              properties: {
                pesertaDidik: { type: Type.STRING },
                materiPelajaranDetail: { type: Type.STRING },
                dplActive: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER }
                },
                capaianPembelajaran: { type: Type.STRING }
              },
              required: ["pesertaDidik", "materiPelajaranDetail", "dplActive", "capaianPembelajaran"]
            },
            desainPembelajaran: {
              type: Type.OBJECT,
              properties: {
                lintasDisiplinIlmu: { type: Type.STRING },
                tujuanPembelajaran: { type: Type.STRING },
                topikPembelajaran: { type: Type.STRING },
                praktikPedagogis: { type: Type.STRING },
                kemitraanPembelajaran: { type: Type.STRING },
                lingkunganPembelajaran: { type: Type.STRING },
                pemanfaatanDigital: { type: Type.STRING },
                awal: { type: Type.STRING }
              },
              required: ["lintasDisiplinIlmu", "tujuanPembelajaran", "topikPembelajaran", "praktikPedagogis", "kemitraanPembelajaran", "lingkunganPembelajaran", "pemanfaatanDigital", "awal"]
            },
            pengalamanBelajar: {
              type: Type.OBJECT,
              properties: {
                memahami: { type: Type.STRING },
                mengaplikasi: { type: Type.STRING },
                merefleksi: { type: Type.STRING },
                penutup: { type: Type.STRING }
              },
              required: ["memahami", "mengaplikasi", "merefleksi", "penutup"]
            },
            asesmenPembelajaran: {
              type: Type.OBJECT,
              properties: {
                asesmenAwal: { type: Type.STRING },
                asesmenProses: { type: Type.STRING },
                asesmenAkhir: { type: Type.STRING }
              },
              required: ["asesmenAwal", "asesmenProses", "asesmenAkhir"]
            }
          },
          required: ["sekolah", "namaGuru", "materi", "mataPelajaran", "kelasSemester", "alokasiWaktu", "identifikasi", "desainPembelajaran", "pengalamanBelajar", "asesmenPembelajaran"]
        }
      }
    });

    res.json({ result: response.text });
  } catch (error: any) {
    res.status(500).json({ error: getFriendlyErrorMessage(error) });
  }
});

// API endpoint to generate LKPD based on RPP
app.post("/api/gemini/generate-lkpd", async (req, res) => {
  const { rppContent } = req.body;

  if (!rppContent) {
    res.status(400).json({ error: "Missing required field (rppContent)" });
    return;
  }

  try {
    const prompt = `Buatkan Lembar Kerja Peserta Didik (LKPD) yang menarik, inovatif, dan berstandar nasional Kurikulum dengan Pendekatan DEEP LEARNING (pembelajaran mendalam, meningkatkan nalar kritis). LKPD ini harus diselaraskan secara penuh dengan Rencana Pelaksanaan Pembelajaran (RPP) berikut:
    
    ${rppContent}
    
    Tolong jabarkan sedetail dan sespesifik mungkin dengan bahasa Indonesia yang inspiratif, mendidik, dan mudah dipahami siswa SMK/SMA. JANGAN gunakan teks ringkas atau placeholder.
    
    Struktur data JSON keluaran harus memiliki properti berikut secara lengkap:
    1. judul: Judul LKPD (misal: "Lembar Kerja Peserta Didik (LKPD) - Topik")
    2. infoUmum: Objek berisi (sekolah, mataPelajaran, kelasSemester, materi, alokasiWaktu) yang diekstrak dari RPP.
    3. petunjuk: Array berisi langkah-langkah praktis panduan pengisian LKPD bagi peserta didik.
    4. tujuan: Array berisi tujuan pembelajaran kognitif tingkat tinggi (HOTS), penguatan nalar kritis, dan penerapan praktis.
    5. materiRingkas: Ringkasan konsep esensial materi secara jelas & konseptual (paling tidak 1-2 paragraf padat bermutu).
    6. tugasMemahami: Objek berisi:
       - skenario: Kasus, fenomena mengejutkan, atau pertanyaan pemantik diskusi kelompok.
       - listPertanyaan: Array of string berisi minimal 3 pertanyaan terbuka nalar kritis tingkat tinggi (HOTS) terkait skenario.
    7. tugasMengaplikasi: Objek berisi:
       - instruksiPraktek: Langkah praktis pengerjaan tugas atau studi lapangan terarah.
       - tantanganDuniaNyata: Masalah riil di industri, teknologi, atau lingkungan sekitar untuk dikerjakan siswa.
    8. tugasMerefleksi: Objek berisi:
       - pertanyaanRefleksi: Array of string berisi minimal 2 pertanyaan refleksi batin/pengalaman belajar siswa guna mengonfirmasi pemahaman konsep secara mendalam.
       - intisari: Kalimat penutup yang mendorong siswa menulis rangkuman pemahaman konsep yang diperoleh.
    9. reportsheet: Objek berisi format lembar laporan siswa/kelompok, terdiri dari:
       - instruksi: Petunjuk cara mengisi reportsheet.
       - tabelBaris: Array of object dengan properti (aktivitas, indikatorPencapaian, kolomInputSiswa) yang merinci apa yang harus ditulis siswa pada lembar jawaban.
    10. rubrikPenilaian: Array of object berisi rubrik evaluasi mandiri (self-assessment) / rubrik guru dengan properti:
       - aspek: Nama aspek penilaian (misal: "Pemahaman Konseptual", "Penalaran Kritis", "Kolaborasi Kelompok", "Kreativitas Solusi").
       - kriteriaSangatBaik: Deskripsi jika siswa mencapai kategori sangat baik.
       - kriteriaCukup: Deskripsi kategori cukup.
       - kriteriaKurang: Deskripsi kategori perlu bimbingan.`;

    const response = await generateContentWithRetry({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            infoUmum: {
              type: Type.OBJECT,
              properties: {
                sekolah: { type: Type.STRING },
                mataPelajaran: { type: Type.STRING },
                kelasSemester: { type: Type.STRING },
                materi: { type: Type.STRING },
                alokasiWaktu: { type: Type.STRING }
              },
              required: ["sekolah", "mataPelajaran", "kelasSemester", "materi", "alokasiWaktu"]
            },
            petunjuk: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            tujuan: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            materiRingkas: { type: Type.STRING },
            tugasMemahami: {
              type: Type.OBJECT,
              properties: {
                skenario: { type: Type.STRING },
                listPertanyaan: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                }
              },
              required: ["skenario", "listPertanyaan"]
            },
            tugasMengaplikasi: {
              type: Type.OBJECT,
              properties: {
                instruksiPraktek: { type: Type.STRING },
                tantanganDuniaNyata: { type: Type.STRING }
              },
              required: ["instruksiPraktek", "tantanganDuniaNyata"]
            },
            tugasMerefleksi: {
              type: Type.OBJECT,
              properties: {
                pertanyaanRefleksi: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                intisari: { type: Type.STRING }
              },
              required: ["pertanyaanRefleksi", "intisari"]
            },
            reportsheet: {
              type: Type.OBJECT,
              properties: {
                instruksi: { type: Type.STRING },
                tabelBaris: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      aktivitas: { type: Type.STRING },
                      indikatorPencapaian: { type: Type.STRING },
                      kolomInputSiswa: { type: Type.STRING }
                    },
                    required: ["aktivitas", "indikatorPencapaian", "kolomInputSiswa"]
                  }
                }
              },
              required: ["instruksi", "tabelBaris"]
            },
            rubrikPenilaian: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  aspek: { type: Type.STRING },
                  kriteriaSangatBaik: { type: Type.STRING },
                  kriteriaCukup: { type: Type.STRING },
                  kriteriaKurang: { type: Type.STRING }
                },
                required: ["aspek", "kriteriaSangatBaik", "kriteriaCukup", "kriteriaKurang"]
              }
            }
          },
          required: [
            "judul",
            "infoUmum",
            "petunjuk",
            "tujuan",
            "materiRingkas",
            "tugasMemahami",
            "tugasMengaplikasi",
            "tugasMerefleksi",
            "reportsheet",
            "rubrikPenilaian"
          ]
        }
      }
    });

    res.json({ result: response.text });
  } catch (error: any) {
    res.status(500).json({ error: getFriendlyErrorMessage(error) });
  }
});

// API endpoint to generate Capaian Pembelajaran, TP, IPK Matrix & ATP
app.post("/api/gemini/generate-cp-matrix", async (req, res) => {
  const { pdfData, pdfMimeType, subjectName, kelas, semesterOption, textContext } = req.body;

  try {
    const parts: any[] = [];

    if (pdfData && pdfMimeType) {
      let base64Data = pdfData;
      if (base64Data.includes(";base64,")) {
        base64Data = base64Data.split(";base64,").pop() || "";
      }
      parts.push({
        inlineData: {
          mimeType: pdfMimeType,
          data: base64Data,
        },
      });
    }

    const systemPromptMessage = `Kamu adalah Pakar Kurikulum SMK Indonesia, khususnya dalam membedah Capaian Pembelajaran (CP) menjadi Tujuan Pembelajaran (TP), Materi, dan Indikator Pencapaian Kompetensi (IPK) sesuai format resmi Panduan Pembelajaran Kurikulum Merdeka SMK.

Tugasmu:
Berdasarkan dokumen panduan pembelajaran SMK atau teks Capaian Pembelajaran yang dilampirkan/dimasukkan, lakukan breakdown secara UTUH, DETAIL, LENGKAP, dan BERURUTAN tanpa melewatkan satu topik pun untuk:
- Elemen / Mata Pelajaran: ${subjectName || "Produktif Kejuruan SMK"}
- Target Tingkat Kelas / Fase: ${kelas || "XI / XII"}
- Pilihan Struktur Semester: ${semesterOption === "4" ? "4 Semester Berkelanjutan (Kelas XI dan XII)" : (semesterOption === "2_xi" ? "2 Semester (Hanya Kelas XI)" : (semesterOption === "2_xii" ? "2 Semester (Hanya Kelas XII)" : "2 Semester"))}

ATURAN WAJIB, KECEPATAN & KELENGKAPAN (ANTI-PERPANJANG):
1. BACA SELURUH ISI FILE DENGAN SANGAT CERMAT. Setiap sub-sistem yang tertulis di dalam file atau kurikulum SMK standar HARUS memiliki baris tujuannya masing-masing.
2. AGAR PROSES PEMINDAIAN SANGAT CEPAT: Gunakan kalimat yang ringkas, super-padat (concise), langsung pada inti kompetensi, dan presisi di setiap CP, TP, IPK, dan Materi Pokok. DILARANG keras bertele-tele atau membuat narasi teoretis yang panjang lebar! Setiap butir teks cukup berisi 1 kalimat jitu, lugas, dan padat. Hal ini penting untuk mengoptimalkan token generation demi kecepatan tinggi (mengurangi waktu tunggu pengguna hingga 50%).
3. JIKA berkas berkaitan dengan "Kelistrikan Sepeda Motor", "Perawatan Kelistrikan", maupun "Elektronika Kendaraan", KAMU WAJIB memunculkan seluruh sistem kelistrikan secara eksplisit dan ringkas:
   * Sistem Pengapian (CDI/transistorized, busi, koil)
   * Sistem Pengisian (Spul, regulator/kiprok, baterai/accu)
   * Sistem Starter (Motor starter, relay, switch)
   * Sistem Penerangan (Lampu kepala, lampu belakang, panel)
   * Sistem Instrumen & Sinyal (Klakson, sein/flasher, fuel level, sensor)
   * SISTEM PENGAMAN MODERN (Alarm pengaman, Immobilizer, Smart Key / Keyless, GPS anti-theft). Jangan ringkas keluar sistem alarm ini dari daftar!
   * Sistem Kontrol Elektronik (ECU, sensor & aktuator EFI, OBD scanner)

ATURAN STRUKTUR SEMESTER & LEVELING KOGNITIF (BLOOM):
1. Jika struktur semester adalah "4 Semester Berkelanjutan (Kelas XI dan XII)":
   * Susun alokasi Tujuan Pembelajaran (TP) secara merata mencakup Kelas XI (Semester Ganjil & Genap) DAN Kelas XII (Semester Ganjil & Genap).
   * Lakukan LEVELING MATERI secara ringkas:
     - Kelas XI: Berfokus pada kompetensi kognitif dasar/sedang (C1-C4: Mengingat, Memahami, Menerapkan, Menganalisis dasar).
     - Kelas XII: Berfokus pada kompetensi kognitif tinggi/mahir (C4-C6: Menganalisis mendalam, Mengevaluasi, Troubleshooting/Perbaikan komprehensif, rekondisi, pengujian akhir).
2. Jika struktur semester adalah "2 Semester": sesuaikan sebaran secara proporsional untuk tingkat kelas sasaran (${kelas || "XI"}) saja.
3. Tampilkan aspek kejuruan: "Analisis", "Perbaikan", atau "Troubleshooting".

Susun output menjadi matriks mendasar berbentuk baris-baris berurutan untuk setiap Elemen yang sesuai.
Untuk setiap Elemen, lakukan pemetaan mendatar (horizontal) yang memecah capaian tersebut menjadi butir-butir baris pembelajaran yang memiliki:
1. Capaian Pembelajaran (CP) spesifik/penggalan kompetensi khusus (misal: "mendiagnosis gangguan sistem alarm").
2. Materi Pokok spesifik (misal: "Sistem alarm & immobilizer").
3. Tujuan Pembelajaran (TP) yang diturunkan langsung dari CP spesifik tersebut (misal: "Mendiagnosis kerusakan sistem alarm sepeda motor").
4. Rangkaian Indikator Pencapaian Kompetensi (IPK) yang konkret dan terukur (minimal 2 butir IPK menggunakan KKO). Tanpa penomoran manual.
5. Estimasi alokasi Jam Pelajaran (JP), kelas ("XI" atau "XII"), semester ("Ganjil" atau "Genap"), dan sebaran Minggu Efektif.

Penjelasan Teknis Guru Tambahan: ${textContext || "Gunakan panduan pembelajaran SMK standar."}

Pastikan data dikembalikan UTUH, LENGKAP, dan BERURUTAN, namun ditulis dengan kalimat sepadat dan seringkas mungkin agar tidak memakan waktu loading lama.`;

    parts.push({ text: systemPromptMessage });

    const response = await generateContentWithRetry({
      model: "gemini-3.5-flash",
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mataPelajaran: { type: Type.STRING },
            programKeahlian: { type: Type.STRING },
            matriks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  elemen: { type: Type.STRING, description: "Nama elemen materi pokok kompetensi" },
                  cp: { type: Type.STRING, description: "Capaian Pembelajaran (CP) utuh untuk elemen ini" },
                  tujuanPembelajaran: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        cp: { type: Type.STRING, description: "Penggalan Capaian Pembelajaran (CP) spesifik untuk baris ini" },
                        materi: { type: Type.STRING, description: "Materi Pokok Pembelajaran spesifik" },
                        tp: { type: Type.STRING, description: "Uraian Tujuan Pembelajaran (TP) hasil pemecahan" },
                        ipk: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: "Butir Indikator Pencapaian Kompetensi (IPK), tanpa penomoran manual"
                        },
                        kelas: { type: Type.STRING, description: "Tingkat kelas sasaran untuk TP ini, misal 'X', 'XI', atau 'XII'" },
                        jp: { type: Type.INTEGER, description: "Rekomendasi alokasi Jam Pelajaran (JP), misal 12, 18, 24" },
                        semester: { type: Type.STRING, description: "Pilihan semester: 'Ganjil' atau 'Genap'" },
                        mingguEfektif: { type: Type.STRING, description: "Estimasi minggu pelaksanaan, misal: 'Minggu 1 s/d 4'" }
                      },
                      required: ["cp", "kelas", "materi", "tp", "ipk", "jp", "semester", "mingguEfektif"]
                    }
                  }
                },
                required: ["elemen", "cp", "tujuanPembelajaran"]
              }
            }
          },
          required: ["mataPelajaran", "programKeahlian", "matriks"]
        },
      },
    });

    res.json({ result: JSON.parse(response.text || "{}") });
  } catch (error: any) {
    res.status(500).json({ error: getFriendlyErrorMessage(error) });
  }
});

// API endpoint to generate questions for Bank Soal AI
app.post("/api/gemini/generate-soal", async (req, res) => {
  const { kelas, subject, topik, jumlah } = req.body;
  const count = parseInt(jumlah) || 5;

  if (!kelas || !subject || !topik) {
    res.status(400).json({ error: "Missing required fields (kelas, subject, topik)" });
    return;
  }

  try {
    const prompt = `Buatkan ${count} soal pilihan ganda (A, B, C, D) yang relevan untuk target pembelajaran:
Kelas: ${kelas}
Mata Pelajaran: ${subject}
Topik: ${topik}

Keluarkan data berupa JSON murni sesuai dengan schema yang ditentukan. Soal harus berbahasa Indonesia yang baik, menantang dan mendidik.`;

    const response = await generateContentWithRetry({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          description: "Daftar pertanyaan pilihan ganda yang dihasilkan otomatis",
          items: {
            type: Type.OBJECT,
            properties: {
              question: {
                type: Type.STRING,
                description: "Teks pertanyaan soal",
              },
              optionA: {
                type: Type.STRING,
                description: "Pilihan jawaban A",
              },
              optionB: {
                type: Type.STRING,
                description: "Pilihan jawaban B",
              },
              optionC: {
                type: Type.STRING,
                description: "Pilihan jawaban C",
              },
              optionD: {
                type: Type.STRING,
                description: "Pilihan jawaban D",
              },
              answer: {
                type: Type.STRING,
                enum: ["A", "B", "C", "D"],
                description: "Kunci jawaban yang benar (A, B, C, atau D)",
              },
            },
            required: ["question", "optionA", "optionB", "optionC", "optionD", "answer"],
          },
        },
      },
    });

    const parsedData = JSON.parse(response.text || "[]");
    res.json({ questions: parsedData });
  } catch (error: any) {
    res.status(500).json({ error: getFriendlyErrorMessage(error) });
  }
});

// Setup Vite Dev server or Serve output folder
async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server fully running on http://localhost:${PORT}`);
  });
}

bootstrap();
