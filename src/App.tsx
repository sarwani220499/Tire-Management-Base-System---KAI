import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Activity,
  ArrowDownUp,
  ArrowRightLeft,
  ClipboardCheck,
  Database,
  FileBarChart2,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Truck,
  Users,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import type { NavSectionId, TmsDataState, UserAccount } from './types/tms';
import {
  loadAllTmsData,
  seedStarterMiningFleet,
  syncUserAccount,
  UnauthorizedEmailError,
} from './services/tmsService';
import {
  canAccessSection,
  canApproveEngineering,
  canManageConsumables,
  canManageFleet,
  canManageMasterData,
  canManageStock,
  canOperateTyres,
  canSeedFleet,
} from './utils/rbac';
import { DashboardView } from './modules/DashboardView';
import { UnitPopulationView } from './modules/UnitPopulationView';
import { ChangeVesselView } from './modules/ChangeVesselView';
import { UpdateKmUnitView } from './modules/UpdateKmUnitView';
import { RemoveInstallView } from './modules/RemoveInstallView';
import { TyreConsumableView } from './modules/TyreConsumableView';
import { TyreRunningView } from './modules/TyreRunningView';
import { TyreStockView } from './modules/TyreStockView';
import { TyreLifetimeView } from './modules/TyreLifetimeView';
import { TyreScrapView } from './modules/TyreScrapView';
import { TyreRepairView } from './modules/TyreRepairView';
import { TyreInspectionView } from './modules/TyreInspectionView';
import { ReportsView } from './modules/ReportsView';
import { MasterDataView } from './modules/MasterDataView';
import { UserManagementView } from './modules/UserManagementView';

const EMPTY_STATE: TmsDataState = {
  users: [],
  authorizedEmails: [],
  brands: [],
  sizes: [],
  units: [],
  vessels: [],
  sets: [],
  positions: [],
  tyres: [],
  receivings: [],
  transactions: [],
  segments: [],
  changeVessels: [],
  meterLogs: [],
  consumptions: [],
  stockMovements: [],
  repairs: [],
  scraps: [],
  inspections: [],
  auditLogs: [],
};

const NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'unit_population', label: 'Unit Population', icon: Truck },
  { id: 'change_vessel', label: 'Change Vessel', icon: ArrowRightLeft },
  { id: 'update_km', label: 'Update KM Unit', icon: Gauge },
  { id: 'remove_install', label: 'Remove & Install Tyre', icon: ArrowDownUp },
  { id: 'tyre_consumable', label: 'Tyre Consumable', icon: Package },
  { id: 'tyre_running', label: 'Tyre Running', icon: Activity },
  { id: 'tyre_stock', label: 'Tyre Stock / Spare', icon: Warehouse },
  { id: 'tyre_lifetime', label: 'Tyre Lifetime Analysis', icon: TrendingUp },
  { id: 'tyre_scrap', label: 'Tyre Scrap', icon: ShieldAlert },
  { id: 'tyre_repair', label: 'Tyre Repair', icon: Wrench },
  { id: 'tyre_inspection', label: 'Tyre Inspection', icon: ClipboardCheck },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'master_data', label: 'Master Data', icon: Database },
  { id: 'user_management', label: 'User Management', icon: Users },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccount | null>(null);
  const [data, setData] = useState<TmsDataState>(EMPTY_STATE);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);

  const refreshData = useCallback(async (profile: UserAccount | null) => {
    if (!profile) return;
    setLoadingData(true);
    setDataError('');
    try {
      const next = await loadAllTmsData(profile.role === 'Super Admin');
      setData(next);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal memuat data armada.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setUnauthorizedEmail(null);
      if (user) {
        try {
          const profile = await syncUserAccount(
            user.uid,
            user.email || '',
            user.displayName || '',
          );
          setUserProfile(profile);
          if (profile.status === 'Active') {
            await refreshData(profile);
          }
        } catch (err) {
          setUserProfile(null);
          setData(EMPTY_STATE);
          if (err instanceof UnauthorizedEmailError) {
            setUnauthorizedEmail(err.email);
            setDataError('');
          } else {
            setDataError(err instanceof Error ? err.message : 'Verifikasi akun gagal.');
          }
        }
      } else {
        setUserProfile(null);
        setData(EMPTY_STATE);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [refreshData]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setDataError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setDataError(
          `Domain belum diizinkan di Firebase Authentication (${host}). Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/popup-blocked' || rawMsg.includes('auth/popup-blocked')) {
        setDataError(
          'Jendela popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.',
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        rawMsg.includes('auth/popup-closed-by-user')
      ) {
        setDataError('Proses login dibatalkan sebelum selesai. Silakan coba lagi.');
      } else {
        setDataError(rawMsg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSeedFleet = async () => {
    if (!userProfile) return;
    setSeeding(true);
    try {
      await seedStarterMiningFleet(userProfile);
      await refreshData(userProfile);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to initialize fleet data.');
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B162C] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-300 font-medium">Memuat HaulTyre TMS...</p>
        </div>
      </div>
    );
  }

  if (unauthorizedEmail) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Akses Ditolak — Email Belum Terdaftar
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Akun Google <span className="font-mono font-semibold">{unauthorizedEmail}</span> belum
            didaftarkan oleh Super Admin untuk mengakses Tire Maintenance (TMS). Silakan hubungi
            Super Admin agar email Anda ditambahkan beserta role aksesnya.
          </p>
          <button
            type="button"
            onClick={() => {
              setUnauthorizedEmail(null);
              void signOutUser();
            }}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            Keluar &amp; Ganti Akun
          </button>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return (
      <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-2">
        <div className="relative bg-[#0B162C] text-white flex flex-col justify-between p-8 lg:p-12 overflow-hidden">
          <img
            src="/assets/aistudio/wdwdw_5fa9f798.png"
            alt="PT. Karunia Armada Indonesia Scania hauling fleet"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B162C] via-[#0B162C]/75 to-[#0B162C]/60" />

          <div className="relative z-10">
            <span className="text-lg font-bold tracking-tight text-white font-display">
              Tire Maintenance (TMS)| IP - Hauling
            </span>
          </div>

          <div className="relative z-10 max-w-lg space-y-4 py-12">
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight font-display">
              Centralized Fleet Tyre Operations &amp; Lifetime Control
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Synchronize Prime Mover, Vessel 1, Dolly, and Vessel 2 population, Change Vessel logs, Excel-grade Remove &amp; Install transactions, warehouse stock, repair, scrap, and Prime Mover KM lifetime calculations in a single unified ledger.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 pt-2">
              <span>Unit Population</span>
              <span aria-hidden="true">·</span>
              <span>Remove &amp; Install Sync</span>
              <span aria-hidden="true">·</span>
              <span>PM KM Lifetime Engine</span>
              <span aria-hidden="true">·</span>
              <span>Excel &amp; PDF Exports</span>
            </div>
          </div>

          <div className="relative z-10 text-xs text-slate-400">
            Hauling Divison PT. Karunia Armada Indonesia
          </div>
        </div>

        <div className="flex items-center justify-center p-8 lg:p-12">
          <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold text-slate-900 font-display">
                Sign in to Operations Console
              </h2>
              <p className="text-xs text-slate-500">
                Authenticate with your authorized Google account to access role-scoped fleet modules.
              </p>
            </div>

            {dataError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-md text-xs">
                {dataError}
              </div>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignIn}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              {authBusy ? 'Signing in...' : 'Sign in with Google'}
            </button>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Hanya email yang telah didaftarkan Super Admin yang dapat mengakses aplikasi sesuai batas role (Super Admin, Tyre Engineer, Tyre Admin, Tyre Mechanic/Tireman, Section Head, Group Leader).
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (userProfile.status === 'Inactive') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Akun Dinonaktifkan</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Akun Anda (<span className="font-mono">{userProfile.email}</span>) saat ini berstatus
            Nonaktif. Hubungi Super Admin untuk mengaktifkan kembali akses Anda.
          </p>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
          >
            Keluar
          </button>
        </div>
      </div>
    );
  }

  const allowedNavItems = NAV_ITEMS.filter((item) =>
    canAccessSection(userProfile.role, item.id),
  );
  const activeItem =
    allowedNavItems.find((i) => i.id === activeSection) || allowedNavItems[0];
  const currentSectionId = activeItem ? activeItem.id : 'dashboard';

  const fleetSeedable = canSeedFleet(userProfile.role);
  const masterDataEditable = canManageMasterData(userProfile.role);
  const fleetEditable = canManageFleet(userProfile.role);
  const tyreOperable = canOperateTyres(userProfile.role);
  const consumableManageable = canManageConsumables(userProfile.role);
  const stockManageable = canManageStock(userProfile.role);
  const engineeringApprovable = canApproveEngineering(userProfile.role);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#0B162C] text-slate-100 border-r border-slate-800">
        <div className="px-4 py-3.5 border-b border-slate-800 space-y-2.5">
          <div className="bg-white rounded-lg px-3 py-2 flex items-center justify-center">
            <img
              src="/assets/aistudio/16708313701934769148_13889839.jpg"
              alt="PT. Karunia Armada Indonesia"
              className="h-9 w-auto object-contain"
            />
          </div>
          <div className="px-0.5 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-tight text-white font-display whitespace-nowrap">
              Tire Maintenance (TMS)
            </span>
            <span className="text-[10px] font-mono text-slate-400">IP - Hauling</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {allowedNavItems.map((item) => {
            const Icon = item.icon;
            const active = currentSectionId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className="text-xs">
            <div className="font-medium text-white truncate">{userProfile.displayName}</div>
            <div className="text-[11px] text-slate-400 truncate">
              {userProfile.role} · {userProfile.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-xs text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0B162C] text-slate-100 flex flex-col h-full z-10">
            <div className="px-4 py-3.5 border-b border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="bg-white rounded-lg px-2.5 py-1.5 flex-1 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/16708313701934769148_13889839.jpg"
                    alt="PT. Karunia Armada Indonesia"
                    className="h-8 w-auto object-contain"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup Menu"
                  className="p-1.5 text-slate-300 hover:text-white shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="px-0.5 flex items-center justify-between">
                <span className="text-xs font-semibold font-display text-white">
                  Tire Maintenance (TMS)
                </span>
                <span className="text-[10px] font-mono text-slate-400">IP - Hauling</span>
              </div>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {allowedNavItems.map((item) => {
                const Icon = item.icon;
                const active = currentSectionId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-left ${
                      active ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-white/10 text-xs text-slate-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka Menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">Operasional</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate font-display">
                {activeItem?.label || 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={loadingData}
              onClick={() => refreshData(userProfile)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Sinkron Data
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">
          {dataError && (
            <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs flex items-center gap-2">
              <Activity className="w-4 h-4 shrink-0" />
              <span>{dataError}</span>
            </div>
          )}

          {currentSectionId === 'dashboard' && (
            <DashboardView
              data={data}
              onNavigate={(sec) => setActiveSection(sec)}
              onSeedFleet={handleSeedFleet}
              seeding={seeding}
              canManageFleet={fleetSeedable}
            />
          )}

          {currentSectionId === 'unit_population' && (
            <UnitPopulationView
              data={data}
              currentUser={userProfile}
              canEdit={fleetEditable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'change_vessel' && (
            <ChangeVesselView
              data={data}
              currentUser={userProfile}
              canEdit={fleetEditable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'update_km' && (
            <UpdateKmUnitView
              data={data}
              currentUser={userProfile}
              canOperate={tyreOperable}
              onRefresh={() => refreshData(userProfile)}
              onNavigate={(sec) => setActiveSection(sec)}
            />
          )}

          {currentSectionId === 'remove_install' && (
            <RemoveInstallView
              data={data}
              currentUser={userProfile}
              canOperate={tyreOperable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'tyre_consumable' && (
            <TyreConsumableView
              data={data}
              currentUser={userProfile}
              canManageStock={consumableManageable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'tyre_running' && (
            <TyreRunningView
              data={data}
              currentUser={userProfile}
              canOperate={tyreOperable}
              onRefresh={() => refreshData(userProfile)}
              onNavigate={(sec) => setActiveSection(sec)}
            />
          )}

          {currentSectionId === 'tyre_stock' && (
            <TyreStockView
              data={data}
              currentUser={userProfile}
              canManageStock={stockManageable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'tyre_lifetime' && <TyreLifetimeView data={data} />}

          {currentSectionId === 'tyre_scrap' && (
            <TyreScrapView
              data={data}
              currentUser={userProfile}
              canApprove={engineeringApprovable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'tyre_repair' && (
            <TyreRepairView
              data={data}
              currentUser={userProfile}
              canOperate={tyreOperable}
              canApprove={engineeringApprovable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'tyre_inspection' && (
            <TyreInspectionView
              data={data}
              currentUser={userProfile}
              canInspect={tyreOperable || stockManageable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'reports' && <ReportsView data={data} />}

          {currentSectionId === 'master_data' && (
            <MasterDataView
              data={data}
              currentUser={userProfile}
              canManage={masterDataEditable}
              onRefresh={() => refreshData(userProfile)}
            />
          )}

          {currentSectionId === 'user_management' && (
            <UserManagementView
              data={data}
              currentUser={userProfile}
              onRefresh={() => refreshData(userProfile)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
