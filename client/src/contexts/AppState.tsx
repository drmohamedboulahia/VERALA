/** Field Ledger style reminder: local-first app state exposes network status without making the rule engine cloud-dependent. */
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getPreferences, initialiseLocalData, savePreferences } from "@/lib/local-db";
import type { ClinicianProfile, UserPreferences } from "@/lib/types";
import { DEFAULT_PREFERENCES } from "@/lib/types";
interface AppStateValue { ready: boolean; databaseError?: string; preferences: UserPreferences; clinician?: ClinicianProfile; isOffline: boolean; networkAvailable: boolean; setClinician: (profile: ClinicianProfile) => Promise<void>; setSimulatedOffline: (enabled: boolean) => Promise<void>; }
const AppStateContext = createContext<AppStateValue | undefined>(undefined);
export function AppStateProvider({ children }: { children: React.ReactNode }) { const [ready, setReady] = useState(false); const [databaseError, setDatabaseError] = useState<string>(); const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES); const [networkAvailable, setNetworkAvailable] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => { let active = true; async function hydrate() { try { await initialiseLocalData(); const stored = await getPreferences(); if (active && stored) setPreferences({ ...DEFAULT_PREFERENCES, ...stored }); } catch (error) { if (active) setDatabaseError(error instanceof Error ? error.message : "Local database unavailable."); } finally { if (active) setReady(true); } } hydrate(); return () => { active = false; }; }, []);
  useEffect(() => { const onOnline = () => setNetworkAvailable(true); const onOffline = () => setNetworkAvailable(false); window.addEventListener("online", onOnline); window.addEventListener("offline", onOffline); return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); }; }, []);
  async function persist(next: UserPreferences) { setPreferences(next); await savePreferences(next); }
  const value = useMemo<AppStateValue>(() => ({ ready, databaseError, preferences, clinician: preferences.clinician, networkAvailable, isOffline: preferences.simulatedOffline || !networkAvailable, setClinician: async (profile) => persist({ ...preferences, clinician: profile }), setSimulatedOffline: async (enabled) => persist({ ...preferences, simulatedOffline: enabled }) }), [ready, databaseError, preferences, networkAvailable]);
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>; }
export function useAppState() { const context = useContext(AppStateContext); if (!context) throw new Error("useAppState must be used within AppStateProvider."); return context; }
