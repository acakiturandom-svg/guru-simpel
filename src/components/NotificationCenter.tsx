/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { RealtimeNotification } from "../types";
import { Bell, X, Info, AlertTriangle } from "lucide-react";

// Global helper to trigger real-time notification
export async function triggerNotification(title: string, message: string, type: "grade_update" | "student_absence", studentId: string) {
  try {
    await addDoc(collection(db, "notifications"), {
      title,
      message,
      type,
      studentId,
      date: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.error("Error triggerNotification: ", error);
  }
}

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const [toast, setToast] = useState<RealtimeNotification | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const q = query(collection(db, "notifications"), orderBy("date", "desc"), limit(20));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: RealtimeNotification[] = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as any);
      });

      // Show latest as visual toast if it's new
      if (list.length > 0 && notifications.length > 0) {
        const latest = list[0];
        const alreadyExists = notifications.some(n => n.id === latest.id);
        if (!alreadyExists) {
          setToast(latest);
          // Dismiss after 6 seconds
          setTimeout(() => setToast(null), 6000);
        }
      }

      setNotifications(list);
    }, (error) => {
      console.error("Notification listener error: ", error);
    });

    return () => unsubscribe();
  }, [notifications.length]);

  return (
    <div className="relative inline-block">
      {/* Toast Overlay */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm w-full bg-slate-900 border border-teal-500 rounded-xl shadow-2xl p-4 flex gap-3 items-start animate-bounce text-white">
          <div className="p-2 bg-teal-950 text-teal-400 rounded-lg shrink-0">
            {toast.type === "grade_update" ? <Bell className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5 text-amber-500" />}
          </div>
          <div className="flex-1">
            <h4 className="font-semibold text-sm">{toast.title}</h4>
            <p className="text-xs text-slate-300 mt-1">{toast.message}</p>
          </div>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Bell Icon Switcher */}
      <button
        id="notification-bell-btn"
        className="p-2 relative rounded-xl hover:bg-slate-100 transition text-slate-600 focus:outline-none"
        onClick={() => setIsOpen(!isOpen)}
      >
        <Bell className="h-6 w-6" />
        {notifications.length > 0 && (
          <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 bg-rose-500 rounded-full ring-2 ring-white"></span>
        )}
      </button>

      {/* Drawer */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-40 text-slate-800">
          <div className="px-4 py-2 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-2xl">
            <span className="font-semibold text-slate-700 text-sm">Notifikasi Real-time</span>
            <span className="text-xs bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-medium">
              {notifications.length} Info
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto mt-1" style={{ contentVisibility: "auto" }}>
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">
                Belum ada notifikasi baru
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className="px-4 py-3 hover:bg-slate-50 transition border-b border-slate-50 last:border-0 text-left"
                >
                  <div className="flex gap-2 items-start">
                    {notif.type === "grade_update" ? (
                      <Info className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold text-xs text-slate-700">{notif.title}</p>
                      <p className="text-xs text-slate-500 mt-1">{notif.message}</p>
                      <span className="text-[10px] text-slate-400 font-mono mt-1 block">
                        {new Date(notif.date).toLocaleTimeString("id", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
