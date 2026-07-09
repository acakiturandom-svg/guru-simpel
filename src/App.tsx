/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { bootstrapDatabaseIfEmpty } from "./dataBootstrap";
import { isBrowserOnline } from "./firebase";
import LoginPage from "./components/LoginPage";
import NotificationCenter from "./components/NotificationCenter";
import AdminDashboard from "./components/AdminDashboard";
import TeacherMapelDashboard from "./components/TeacherMapelDashboard";
import WaliDashboard from "./components/WaliDashboard";
import BKDashboard from "./components/BKDashboard";
import PiketDashboard from "./components/PiketDashboard";
import StudentDashboard from "./components/StudentDashboard";
import { School, UserCheck, ShieldAlert, GraduationCap, Calendar, Users, Sliders, PlaySquare, LogOut } from "lucide-react";

type RoleType = "admin" | "guru_mapel" | "wali_kelas" | "bk" | "piket" | "orang_tua";

export default function App() {
  const [activeRole, setActiveRole] = useState<RoleType>("orang_tua");
  const [onlineStatus, setOnlineStatus] = useState(isBrowserOnline());

  // Real auth states
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem("siakad_logged_in") === "true";
  });
  const [loggedInUser, setLoggedInUser] = useState<{
    id: string;
    nama: string;
    username: string;
    role: "admin" | "guru_mapel" | "bk" | "piket" | "siswa";
    details?: any;
  } | null>(() => {
    const stored = localStorage.getItem("siakad_user_details");
    return stored ? JSON.parse(stored) : null;
  });

  // Automatically update the activeRole state based on currently logged in user role
  useEffect(() => {
    if (isLoggedIn && loggedInUser) {
      if (loggedInUser.role === "admin") {
        setActiveRole("admin");
      } else if (loggedInUser.role === "guru_mapel") {
        setActiveRole("guru_mapel");
      } else if (loggedInUser.role === "bk") {
        setActiveRole("bk");
      } else if (loggedInUser.role === "piket") {
        setActiveRole("piket");
      } else if (loggedInUser.role === "siswa") {
        setActiveRole("orang_tua");
      }
    }
  }, [isLoggedIn, loggedInUser]);

  useEffect(() => {
    const handleOnline = () => setOnlineStatus(true);
    const handleOffline = () => setOnlineStatus(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Run database bootstrapping on first execution to ensure sample state is populated
  useEffect(() => {
    const seed = async () => {
      try {
        await bootstrapDatabaseIfEmpty();
        console.log("Database bootstrap successfully checked / run.");
      } catch (err) {
        console.error("Database seed failed: ", err);
      }
    };
    seed();
  }, []);

  const handleLoginSuccess = (user: {
    id: string;
    nama: string;
    username: string;
    role: "admin" | "guru_mapel" | "bk" | "piket" | "siswa";
    details?: any;
  }) => {
    setLoggedInUser(user);
    setIsLoggedIn(true);
    localStorage.setItem("siakad_logged_in", "true");
    localStorage.setItem("siakad_user_details", JSON.stringify(user));
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setLoggedInUser(null);
    localStorage.removeItem("siakad_logged_in");
    localStorage.removeItem("siakad_user_details");
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 justify-between">
        <main className="flex-1 flex items-center justify-center">
          <LoginPage onLoginSuccess={handleLoginSuccess} />
        </main>
        <footer className="bg-slate-900 text-slate-400 py-6 border-t border-slate-850 text-center text-xs">
          <div className="max-w-7xl mx-auto px-4">
            <p>© 2026 GURU-SIMPEL - Rubi Hartanto,S.T. All rights reserved.</p>
            <p className="text-[10px] text-slate-500 mt-1">Platform pendukung kinerja dan administrasi Guru Hebat Indonesia.</p>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800">
      
      {/* Universal Institutional Header - Sleek Light Theme Alignment */}
      <header className="bg-white text-slate-800 border-b border-slate-200 shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 text-white p-2.5 rounded-xl shadow-md shadow-indigo-100">
              <School className="h-5.5 w-5.5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 tracking-tight font-display">GURU-SIMPEL</h1>
              <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Sistem Manajemen Pembelajaran Guru</p>
            </div>
          </div>

          {/* Active User Information & Customized Tab Swappers */}
          <div className="flex items-center gap-3">
            {loggedInUser && (
              <div className="bg-slate-100 border border-slate-200/80 rounded-2xl px-4 py-1.5 hidden md:flex flex-col text-left">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-700">Terautentikasi</span>
                <span className="text-[11px] font-bold text-slate-800 leading-tight mt-0.5">{loggedInUser.nama}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            {/* Connection Sync Badge */}
            <div className="hidden sm:flex items-center bg-slate-50 border border-slate-200/80 rounded-full px-3 py-1 gap-2">
              <span className={`w-2 h-2 rounded-full ${onlineStatus ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}></span>
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                {onlineStatus ? "Sistem Online" : "Mode Offline"}
              </span>
            </div>

            {/* Real-time Alerts Bell */}
            <NotificationCenter />

            {/* Quick Logout button */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 bg-rose-50 border border-rose-200/80 hover:bg-rose-100 hover:border-rose-300 text-rose-700 font-extrabold px-3 py-1 rounded-xl text-[11px] uppercase tracking-wide transition duration-150 shadow-sm shadow-rose-50"
              title="Keluar dari sistem"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>

        </div>
      </header>

      {/* Mobile user role banner */}
      <div className="lg:hidden bg-slate-900 text-slate-200 p-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex flex-col text-left">
          <span className="text-[9px] font-extrabold uppercase text-slate-400 tracking-wide">Pengguna Aktif:</span>
          <span className="text-xs font-bold text-white mt-0.5">{loggedInUser?.nama}</span>
        </div>
        {loggedInUser?.role === "guru_mapel" ? (
          <select
            className="bg-slate-800 border border-slate-700 rounded-lg text-xs p-1 px-2 font-extrabold focus:outline-none text-white text-right"
            value={activeRole}
            onChange={(e) => setActiveRole(e.target.value as RoleType)}
          >
            <option value="guru_mapel">Guru Mapel</option>
            <option value="wali_kelas">Wali Kelas</option>
          </select>
        ) : (
          <span className="text-[10px] font-extrabold uppercase bg-slate-800 border border-slate-700 px-2 py-0.5 rounded text-indigo-400">
            {loggedInUser?.role === "siswa" ? "SISWA" : loggedInUser?.role?.toUpperCase()}
          </span>
        )}
      </div>

      {/* Main Dashboards mount zone */}
      <main className="flex-1">
        {activeRole === "admin" && (
          <AdminDashboard />
        )}

        {activeRole === "guru_mapel" && (
          <TeacherMapelDashboard
            teacherName={loggedInUser?.role === "guru_mapel" ? loggedInUser.nama : "Ahmad Fauzi, S.Pd."}
            teacherId={loggedInUser?.role === "guru_mapel" ? loggedInUser.id : "guru1"}
            isHomoRoomRegistered={loggedInUser?.role === "guru_mapel" ? (loggedInUser.id === "guru1" || loggedInUser.id === "guru_mapel" || loggedInUser.nama.includes("Ahmad Fauzi")) : true}
            onSwitchToHomeroom={() => setActiveRole("wali_kelas")}
          />
        )}

        {activeRole === "wali_kelas" && (
          <WaliDashboard
            waliClass={loggedInUser?.id === "guru2" ? "X MM 1" : "X RPL 1"}
            teacherName={loggedInUser?.role === "guru_mapel" ? loggedInUser.nama : "Ahmad Fauzi, S.Pd."}
            onSwitchToMapel={() => setActiveRole("guru_mapel")}
          />
        )}

        {activeRole === "bk" && (
          <BKDashboard />
        )}

        {activeRole === "piket" && (
          <PiketDashboard />
        )}

        {activeRole === "orang_tua" && (
          <StudentDashboard
            loggedInStudentId={loggedInUser?.role === "siswa" ? loggedInUser.id : undefined}
          />
        )}
      </main>

      {/* Clean Bottom Footer */}
      <footer className="bg-slate-900 text-slate-400 py-6 border-t border-slate-850 text-center text-xs">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2026 GURU-SIMPEL - Rubi Hartanto,S.T. All rights reserved.</p>
          <p className="text-[10px] text-slate-500 mt-1">Platform pendukung kinerja dan administrasi Guru Hebat Indonesia.</p>
        </div>
      </footer>

    </div>
  );
}
