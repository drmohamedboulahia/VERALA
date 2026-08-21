/** Field Ledger style reminder: IndexedDB ledger for rules, synthetic consultations, preferences, and sync state. */
import { CLINICAL_RULES } from "./rules";
import type { ClinicalRule, ConsultationRecord, UserPreferences } from "./types";

const DB_NAME = "verala-offline-ledger";
const DB_VERSION = 1;
const STORES = { rules: "clinicalRules", consultations: "consultations", preferences: "preferences", syncStatus: "syncStatus" } as const;

interface StoredValue<T> { key: string; value: T; }

function requestToPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
  });
}

function indexedDbFactory(): IDBFactory {
  const factory = typeof window !== "undefined" ? window.indexedDB : globalThis.indexedDB;
  if (!factory) throw new Error("This environment does not support IndexedDB.");
  return factory;
}

export async function openLocalDatabase() {
  const request = indexedDbFactory().open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains(STORES.rules)) database.createObjectStore(STORES.rules, { keyPath: "rule_id" });
    if (!database.objectStoreNames.contains(STORES.consultations)) database.createObjectStore(STORES.consultations, { keyPath: "id" });
    if (!database.objectStoreNames.contains(STORES.preferences)) database.createObjectStore(STORES.preferences, { keyPath: "key" });
    if (!database.objectStoreNames.contains(STORES.syncStatus)) database.createObjectStore(STORES.syncStatus, { keyPath: "key" });
  };
  return requestToPromise(request);
}

export async function initialiseLocalData() {
  const database = await openLocalDatabase();
  const transaction = database.transaction([STORES.rules, STORES.syncStatus], "readwrite");
  CLINICAL_RULES.forEach((rule) => transaction.objectStore(STORES.rules).put(rule));
  transaction.objectStore(STORES.syncStatus).put({ key: "current", value: { state: "local-only", updatedAt: new Date().toISOString() } });
  await transactionDone(transaction);
  database.close();
}

export async function listClinicalRules(): Promise<ClinicalRule[]> {
  const database = await openLocalDatabase();
  const result = await requestToPromise(database.transaction(STORES.rules, "readonly").objectStore(STORES.rules).getAll());
  database.close();
  return result as ClinicalRule[];
}

export async function saveConsultation(record: ConsultationRecord) {
  const database = await openLocalDatabase();
  const transaction = database.transaction(STORES.consultations, "readwrite");
  transaction.objectStore(STORES.consultations).put(record);
  await transactionDone(transaction);
  database.close();
}

export async function listConsultations(): Promise<ConsultationRecord[]> {
  const database = await openLocalDatabase();
  const records = await requestToPromise(database.transaction(STORES.consultations, "readonly").objectStore(STORES.consultations).getAll()) as ConsultationRecord[];
  database.close();
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getConsultation(id: string): Promise<ConsultationRecord | undefined> {
  const database = await openLocalDatabase();
  const record = await requestToPromise(database.transaction(STORES.consultations, "readonly").objectStore(STORES.consultations).get(id)) as ConsultationRecord | undefined;
  database.close();
  return record;
}

export async function getPreferences(): Promise<UserPreferences | undefined> {
  const database = await openLocalDatabase();
  const record = await requestToPromise(database.transaction(STORES.preferences, "readonly").objectStore(STORES.preferences).get("user-preferences")) as StoredValue<UserPreferences> | undefined;
  database.close();
  return record?.value;
}

export async function savePreferences(preferences: UserPreferences) {
  const database = await openLocalDatabase();
  const transaction = database.transaction(STORES.preferences, "readwrite");
  transaction.objectStore(STORES.preferences).put({ key: "user-preferences", value: preferences });
  await transactionDone(transaction);
  database.close();
}
