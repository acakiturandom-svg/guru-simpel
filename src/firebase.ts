/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager, 
  doc, 
  getDocFromServer 
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);

// CRITICAL: Must use firestoreDatabaseId and initialize with robust multi-tab local cache for offline execution
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
}, firebaseConfig.firestoreDatabaseId);

export const auth = getAuth();

// Expose a helper to easily check if browser is online
export const isBrowserOnline = (): boolean => typeof window !== "undefined" ? window.navigator.onLine : true;

// Safe Test Connection on Boot which handles offline/timeout gracefully without crashing or screaming
async function testConnection() {
  try {
    // Attempt a fast server fetch to verify actual cloud connectivity
    await Promise.race([
      getDocFromServer(doc(db, "test", "connection")),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 2500))
    ]);
    console.log("Firebase connection established successfully.");
  } catch (error) {
    // If we're offline, print a friendly, professional warning block instead of high-priority errors
    console.warn("SIAKAD: Currently operating in persistent offline mode (cached local storage active).");
  }
}
testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error Detailed Info: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
