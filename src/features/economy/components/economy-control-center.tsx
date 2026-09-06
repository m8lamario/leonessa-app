"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  BarChart3,
  Coins,
  Gift,
  History,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Tag,
  Trophy,
  Wallet,
} from "lucide-react";
import { PageContainer } from "@/shared/components";
import styles from "./economy-control-center.module.css";

type Tab = "overview" | "sources" | "levels" | "rewards" | "fanta" | "transactions";

type EconomyConfigItem = {
  id: string | null;
  key: string;
  title: string;
  description: string | null;
  category: string;
  rewardXp: number;
  rewardLp: number;
  enabled: boolean;
  maxPerUser: number | null;
  cooldownSeconds: number | null;
};

type HistoryItem = {
  id: string;
  oldValue: number;
  newValue: number;
  oldXp?: number;
  newXp?: number;
  oldEnabled: boolean;
  newEnabled: boolean;
  reason: string | null;
  createdAt: string;
  actor: { name: string | null; surname: string | null; email: string } | null;
  config: { key: string; title: string } | null;
};

type RewardItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  costLp: number;
  imageUrl: string | null;
  stock: number | null;
  active: boolean;
  conditions: string | null;
  maxPerUser: number | null;
  displayOrder: number;
  startsAt: string | null;
  endsAt: string | null;
};

type RedemptionItem = {
  id: string;
  costLp: number;
  status: string;
  code: string | null;
  createdAt: string;
  user: { name: string | null; surname: string | null; email: string };
  reward: { name: string; category: string; costLp: number };
};

type LevelItem = {
  id: string;
  level: number;
  xpRequired: number;
  name: string;
  badgeId: string | null;
  active: boolean;
  sortOrder: number;
  badge: { id: string; name: string } | null;
};

type FantaRuleItem = {
  id: string;
  key: string;
  title: string;
  description: string | null;
  scope: string;
  placement: number | null;
  topN: number | null;
  rewardXp: number;
  rewardLp: number;
  enabled: boolean;
};

type TransactionItem = {
  id: string;
  user: { name: string | null; surname: string | null; email: string };
  sourceType: string;
  reason: string;
  reference: string | null;
  xp: number;
  lp: number;
  createdAt: string;
  status: string;
};

type OverviewData = {
  lpInCirculation: number;
  xpGenerated: number;
  lpSpent: number;
  rewardsRedeemed: number;
  recentActiveUsers: number;
  recentTransactions: Array<{
    id: string;
    amount: number;
    type: string;
    reason: string;
    createdAt: string;
    user: { name: string | null; surname: string | null; email: string };
  }>;
};

type InitialData = {
  overview: OverviewData;
  configs: EconomyConfigItem[];
  history: HistoryItem[];
  rewards: RewardItem[];
  redemptions: RedemptionItem[];
  levels: LevelItem[];
  fantaRules: FantaRuleItem[];
  transactions: TransactionItem[];
};

function formatUser(user: { name: string | null; surname: string | null; email: string }) {
  const name = [user.name, user.surname].filter(Boolean).join(" ");
  return name || user.email;
}

export function EconomyControlCenter({ initialData }: { initialData: InitialData }) {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState(initialData.overview);
  const [configs, setConfigs] = useState(initialData.configs);
  const [history, setHistory] = useState(initialData.history);
  const [rewards, setRewards] = useState(initialData.rewards);
  const [redemptions, setRedemptions] = useState(initialData.redemptions);
  const [levels, setLevels] = useState(initialData.levels);
  const [fantaRules, setFantaRules] = useState(initialData.fantaRules);
  const [transactions, setTransactions] = useState(initialData.transactions);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [editingConfig, setEditingConfig] = useState<EconomyConfigItem | null>(null);
  const [creatingSource, setCreatingSource] = useState(false);
  const [editXp, setEditXp] = useState(0);
  const [editLp, setEditLp] = useState(0);
  const [editEnabled, setEditEnabled] = useState(true);
  const [editReason, setEditReason] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newTitle, setNewTitle] = useState("");

  const [editingReward, setEditingReward] = useState<Partial<RewardItem> | null>(null);
  const [isCreatingReward, setIsCreatingReward] = useState(false);
  const [editingLevel, setEditingLevel] = useState<Partial<LevelItem> | null>(null);
  const [editingRule, setEditingRule] = useState<Partial<FantaRuleItem> | null>(null);
  const [adjustUserId, setAdjustUserId] = useState("");
  const [adjustQuery, setAdjustQuery] = useState("");
  const [adjustMatches, setAdjustMatches] = useState<Array<{ id: string; name: string | null; surname: string | null; email: string }>>([]);
  const [adjustXp, setAdjustXp] = useState(0);
  const [adjustLp, setAdjustLp] = useState(0);
  const [adjustReason, setAdjustReason] = useState("");

  async function refreshAll() {
    setBusy(true);
    try {
      const [overviewRes, configsRes, rewardsRes, redemptionsRes, levelsRes, fantaRes, txRes] = await Promise.all([
        fetch("/api/admin/economy/overview"),
        fetch("/api/admin/economy/configs"),
        fetch("/api/admin/economy/rewards"),
        fetch("/api/admin/economy/redemptions"),
        fetch("/api/admin/economy/levels"),
        fetch("/api/admin/economy/fanta-rules"),
        fetch("/api/admin/economy/transactions"),
      ]);
      if (overviewRes.ok) setOverview((await overviewRes.json()).overview);
      if (configsRes.ok) {
        const data = await configsRes.json();
        setConfigs(data.configs);
        setHistory(data.history);
      }
      if (rewardsRes.ok) setRewards((await rewardsRes.json()).rewards);
      if (redemptionsRes.ok) setRedemptions((await redemptionsRes.json()).redemptions);
      if (levelsRes.ok) setLevels((await levelsRes.json()).levels);
      if (fantaRes.ok) setFantaRules((await fantaRes.json()).rules);
      if (txRes.ok) setTransactions((await txRes.json()).transactions);
      setMessage({ type: "success", text: "Dati aggiornati." });
    } catch {
      setMessage({ type: "error", text: "Impossibile aggiornare i dati." });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveConfig(create = false) {
    if (!editingConfig && !create) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/economy/configs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          create,
          key: create ? newKey : editingConfig?.key,
          title: create ? newTitle : editingConfig?.title,
          rewardXp: editXp,
          rewardLp: editLp,
          enabled: editEnabled,
          reason: editReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Errore salvataggio");
      setMessage({ type: "success", text: create ? "Fonte creata." : "Fonte aggiornata." });
      setEditingConfig(null);
      setCreatingSource(false);
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveReward() {
    if (!editingReward?.name) return;
    setBusy(true);
    try {
      const payload = {
        name: editingReward.name,
        description: editingReward.description,
        category: editingReward.category,
        costLp: editingReward.costLp,
        imageUrl: editingReward.imageUrl,
        stock: editingReward.stock,
        active: editingReward.active,
        conditions: editingReward.conditions,
        maxPerUser: editingReward.maxPerUser,
        displayOrder: editingReward.displayOrder,
        startsAt: editingReward.startsAt,
        endsAt: editingReward.endsAt,
      };
      const res = isCreatingReward
        ? await fetch("/api/admin/economy/rewards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch(`/api/admin/economy/rewards/${editingReward.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Errore premio");
      setEditingReward(null);
      setIsCreatingReward(false);
      setMessage({ type: "success", text: "Premio salvato." });
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteReward(id: string) {
    if (!confirm("Eliminare questo premio?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/economy/rewards/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Errore eliminazione");
      }
      setMessage({ type: "success", text: "Premio eliminato." });
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveLevel() {
    if (!editingLevel) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/economy/levels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingLevel),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Errore livello");
      setEditingLevel(null);
      setMessage({ type: "success", text: "Livello salvato." });
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteLevel(id: string) {
    if (!confirm("Eliminare questo livello?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/economy/levels/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Errore");
      setMessage({ type: "success", text: "Livello eliminato." });
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveRule() {
    if (!editingRule?.key || !editingRule.title) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/economy/fanta-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingRule),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Errore regola");
      setEditingRule(null);
      setMessage({ type: "success", text: "Regola salvata. Resta disattiva finché non la attivi." });
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRule(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/economy/fanta-rules/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Errore eliminazione");
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  async function searchAdjustUsers(query: string) {
    setAdjustQuery(query);
    if (query.trim().length < 2) {
      setAdjustMatches([]);
      return;
    }
    const res = await fetch(`/api/admin/economy/adjust?q=${encodeURIComponent(query)}`);
    if (res.ok) setAdjustMatches((await res.json()).users ?? []);
  }

  async function handleAdjustment() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/economy/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: adjustUserId,
          xpDelta: adjustXp,
          lpDelta: adjustLp,
          reason: adjustReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Errore correzione");
      setMessage({ type: "success", text: "Correzione registrata." });
      setAdjustXp(0);
      setAdjustLp(0);
      setAdjustReason("");
      await refreshAll();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Errore" });
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: typeof Coins }> = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "sources", label: "Sources", icon: Coins },
    { id: "levels", label: "Levels", icon: Layers },
    { id: "rewards", label: "Rewards", icon: Gift },
    { id: "fanta", label: "Fanta Rewards", icon: Trophy },
    { id: "transactions", label: "Transactions", icon: Wallet },
  ];

  return (
    <PageContainer className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Control Center</p>
          <h1>Economy</h1>
          <p className={styles.sub}>
            XP, LP, livelli, fonti e premi. I valori si cambiano da qui, senza toccare il codice.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <Link className={styles.badge} href={"/admin/leghe" as Route}>
            Leghe Sponsor
          </Link>
          <button className={styles.btnSecondary} onClick={() => void refreshAll()} disabled={busy} type="button">
            <RefreshCw size={16} /> Aggiorna
          </button>
        </div>
      </header>

      {message ? (
        <div className={`${styles.message} ${message.type === "success" ? styles.messageSuccess : styles.messageError}`}>
          {message.text}
        </div>
      ) : null}

      <div className={styles.tabs}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              className={`${styles.tabBtn} ${activeTab === tab.id ? styles.activeTab : ""}`}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              type="button"
            >
              <Icon size={16} /> {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" ? (
        <section className={styles.section}>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <span className={styles.statValue}>{overview.lpInCirculation.toLocaleString("it-IT")}</span>
              <span className={styles.statLabel}>LP in circolazione</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statValue}>{overview.xpGenerated.toLocaleString("it-IT")}</span>
              <span className={styles.statLabel}>XP generati</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statValue}>{overview.lpSpent.toLocaleString("it-IT")}</span>
              <span className={styles.statLabel}>LP spesi</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statValue}>{overview.rewardsRedeemed.toLocaleString("it-IT")}</span>
              <span className={styles.statLabel}>Rewards riscattate</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statValue}>{overview.recentActiveUsers.toLocaleString("it-IT")}</span>
              <span className={styles.statLabel}>Utenti attivi 7g</span>
            </div>
          </div>
          <h2>Ultime transazioni</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Utente</th>
                  <th>Tipo</th>
                  <th>Importo</th>
                  <th>Motivo</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentTransactions.map((row) => (
                  <tr key={row.id}>
                    <td>{formatUser(row.user)}</td>
                    <td>{row.type}</td>
                    <td>{row.amount > 0 ? `+${row.amount}` : row.amount}</td>
                    <td>{row.reason}</td>
                    <td>{new Date(row.createdAt).toLocaleString("it-IT")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {activeTab === "sources" ? (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Fonti XP / LP</h2>
            <button
              className={styles.btnPrimary}
              onClick={() => {
                setCreatingSource(true);
                setEditingConfig(null);
                setNewKey("");
                setNewTitle("");
                setEditXp(0);
                setEditLp(0);
                setEditEnabled(true);
                setEditReason("Nuova fonte");
              }}
              type="button"
            >
              <Plus size={16} /> Nuova fonte
            </button>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Fonte</th>
                  <th>XP</th>
                  <th>LP</th>
                  <th>Stato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {configs.map((cfg) => (
                  <tr key={cfg.key}>
                    <td>
                      <strong>{cfg.title}</strong>
                      <div style={{ color: "#8a9fc4", fontSize: "0.74rem" }}>{cfg.key}</div>
                    </td>
                    <td>{cfg.rewardXp}</td>
                    <td>{cfg.rewardLp}</td>
                    <td>
                      <span className={cfg.enabled ? styles.statusActive : styles.statusInactive}>
                        {cfg.enabled ? "ON" : "OFF"}
                      </span>
                    </td>
                    <td>
                      <button
                        className={styles.btnSecondary}
                        onClick={() => {
                          setCreatingSource(false);
                          setEditingConfig(cfg);
                          setEditXp(cfg.rewardXp);
                          setEditLp(cfg.rewardLp);
                          setEditEnabled(cfg.enabled);
                          setEditReason("");
                        }}
                        type="button"
                      >
                        Modifica
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(editingConfig || creatingSource) ? (
            <div style={{ marginTop: 24 }}>
              <h3>{creatingSource ? "Nuova fonte" : `Modifica ${editingConfig?.title}`}</h3>
              <div className={styles.formGrid}>
                {creatingSource ? (
                  <>
                    <div className={styles.formGroup}>
                      <label>Chiave</label>
                      <input className={styles.input} value={newKey} onChange={(e) => setNewKey(e.target.value)} />
                    </div>
                    <div className={styles.formGroup}>
                      <label>Nome</label>
                      <input className={styles.input} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
                    </div>
                  </>
                ) : null}
                <div className={styles.formGroup}>
                  <label>XP</label>
                  <input className={styles.input} min={0} type="number" value={editXp} onChange={(e) => setEditXp(Number(e.target.value))} />
                </div>
                <div className={styles.formGroup}>
                  <label>LP</label>
                  <input className={styles.input} min={0} type="number" value={editLp} onChange={(e) => setEditLp(Number(e.target.value))} />
                </div>
                <div className={styles.formGroup}>
                  <label>Stato</label>
                  <select className={styles.select} value={editEnabled ? "true" : "false"} onChange={(e) => setEditEnabled(e.target.value === "true")}>
                    <option value="true">ON</option>
                    <option value="false">OFF</option>
                  </select>
                </div>
                <div className={styles.formGroup} style={{ gridColumn: "1 / -1" }}>
                  <label>Motivo</label>
                  <input className={styles.input} value={editReason} onChange={(e) => setEditReason(e.target.value)} />
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                <button className={styles.btnPrimary} disabled={busy} onClick={() => void handleSaveConfig(creatingSource)} type="button">
                  <Save size={16} /> Salva
                </button>
                <button className={styles.btnSecondary} onClick={() => { setEditingConfig(null); setCreatingSource(false); }} type="button">
                  Annulla
                </button>
              </div>
            </div>
          ) : null}

          <div style={{ marginTop: 32 }}>
            <h2>Audit fonti</h2>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Admin</th>
                    <th>Fonte</th>
                    <th>LP</th>
                    <th>XP</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row.id}>
                      <td>{new Date(row.createdAt).toLocaleString("it-IT")}</td>
                      <td>{row.actor ? formatUser(row.actor) : "Sistema"}</td>
                      <td>{row.config?.title}</td>
                      <td>{row.oldValue} → {row.newValue}</td>
                      <td>{row.oldXp ?? 0} → {row.newXp ?? 0}</td>
                      <td>{row.reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === "levels" ? (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Livelli</h2>
            <button
              className={styles.btnPrimary}
              onClick={() => setEditingLevel({ level: (levels.at(-1)?.level ?? 0) + 1, xpRequired: 0, name: "", active: true, sortOrder: levels.length + 1 })}
              type="button"
            >
              <Plus size={16} /> Nuovo livello
            </button>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Livello</th>
                  <th>Nome</th>
                  <th>XP richiesti</th>
                  <th>Stato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {levels.map((level) => (
                  <tr key={level.id}>
                    <td>{level.level}</td>
                    <td>{level.name}</td>
                    <td>{level.xpRequired.toLocaleString("it-IT")}</td>
                    <td>
                      <span className={level.active ? styles.statusActive : styles.statusInactive}>
                        {level.active ? "ON" : "OFF"}
                      </span>
                    </td>
                    <td>
                      <button className={styles.btnSecondary} onClick={() => setEditingLevel(level)} type="button">
                        Modifica
                      </button>
                      <button className={styles.btnDanger} onClick={() => void handleDeleteLevel(level.id)} type="button">
                        Elimina
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editingLevel ? (
            <div className={styles.formGrid} style={{ marginTop: 24 }}>
              <div className={styles.formGroup}>
                <label>Livello</label>
                <input className={styles.input} type="number" value={editingLevel.level ?? 1} onChange={(e) => setEditingLevel({ ...editingLevel, level: Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>Nome</label>
                <input className={styles.input} value={editingLevel.name ?? ""} onChange={(e) => setEditingLevel({ ...editingLevel, name: e.target.value })} />
              </div>
              <div className={styles.formGroup}>
                <label>XP richiesti</label>
                <input className={styles.input} type="number" value={editingLevel.xpRequired ?? 0} onChange={(e) => setEditingLevel({ ...editingLevel, xpRequired: Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>Attivo</label>
                <select className={styles.select} value={editingLevel.active ? "true" : "false"} onChange={(e) => setEditingLevel({ ...editingLevel, active: e.target.value === "true" })}>
                  <option value="true">ON</option>
                  <option value="false">OFF</option>
                </select>
              </div>
              <div>
                <button className={styles.btnPrimary} onClick={() => void handleSaveLevel()} type="button"><Save size={16} /> Salva</button>
                <button className={styles.btnSecondary} onClick={() => setEditingLevel(null)} type="button">Annulla</button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeTab === "rewards" ? (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Catalogo premi</h2>
            <button
              className={styles.btnPrimary}
              onClick={() => {
                setIsCreatingReward(true);
                setEditingReward({
                  name: "",
                  description: "",
                  category: "merchandise",
                  costLp: 100,
                  stock: null,
                  active: true,
                  conditions: "",
                  maxPerUser: 1,
                  displayOrder: rewards.length,
                  startsAt: null,
                  endsAt: null,
                });
              }}
              type="button"
            >
              <Plus size={16} /> Nuovo premio
            </button>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Categoria</th>
                  <th>Costo</th>
                  <th>Stock</th>
                  <th>Stato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rewards.map((reward) => (
                  <tr key={reward.id}>
                    <td>{reward.name}</td>
                    <td>{reward.category}</td>
                    <td>{reward.costLp} LP</td>
                    <td>{reward.stock === null ? "Illimitato" : reward.stock}</td>
                    <td>
                      <span className={reward.active ? styles.statusActive : styles.statusInactive}>
                        {reward.active ? "ON" : "OFF"}
                      </span>
                    </td>
                    <td>
                      <button className={styles.btnSecondary} onClick={() => { setIsCreatingReward(false); setEditingReward(reward); }} type="button">
                        Modifica
                      </button>
                      <button className={styles.btnDanger} onClick={() => void handleDeleteReward(reward.id)} type="button">
                        Elimina
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editingReward ? (
            <div className={styles.formGrid} style={{ marginTop: 24 }}>
              <div className={styles.formGroup}>
                <label>Nome</label>
                <input className={styles.input} value={editingReward.name || ""} onChange={(e) => setEditingReward({ ...editingReward, name: e.target.value })} />
              </div>
              <div className={styles.formGroup}>
                <label>Categoria</label>
                <select className={styles.select} value={editingReward.category || "merchandise"} onChange={(e) => setEditingReward({ ...editingReward, category: e.target.value })}>
                  <option value="merchandise">Merchandising</option>
                  <option value="partner">Partner</option>
                  <option value="digital">Digitale</option>
                  <option value="experience">Esperienze</option>
                  <option value="events">Eventi</option>
                  <option value="altro">Altro</option>
                </select>
              </div>
              <div className={styles.formGroup}>
                <label>Costo LP</label>
                <input className={styles.input} type="number" value={editingReward.costLp || 0} onChange={(e) => setEditingReward({ ...editingReward, costLp: Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>Stock (vuoto = illimitato)</label>
                <input className={styles.input} type="number" value={editingReward.stock ?? ""} onChange={(e) => setEditingReward({ ...editingReward, stock: e.target.value === "" ? null : Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>Inizio</label>
                <input className={styles.input} type="datetime-local" value={editingReward.startsAt ? editingReward.startsAt.slice(0, 16) : ""} onChange={(e) => setEditingReward({ ...editingReward, startsAt: e.target.value || null })} />
              </div>
              <div className={styles.formGroup}>
                <label>Fine</label>
                <input className={styles.input} type="datetime-local" value={editingReward.endsAt ? editingReward.endsAt.slice(0, 16) : ""} onChange={(e) => setEditingReward({ ...editingReward, endsAt: e.target.value || null })} />
              </div>
              <div className={styles.formGroup} style={{ gridColumn: "1 / -1" }}>
                <label>Descrizione</label>
                <textarea className={styles.textarea} value={editingReward.description || ""} onChange={(e) => setEditingReward({ ...editingReward, description: e.target.value })} />
              </div>
              <div>
                <button className={styles.btnPrimary} onClick={() => void handleSaveReward()} type="button"><Save size={16} /> Salva premio</button>
                <button className={styles.btnSecondary} onClick={() => setEditingReward(null)} type="button">Annulla</button>
              </div>
            </div>
          ) : null}

          <div style={{ marginTop: 32 }}>
            <h2><Tag size={16} /> Riscatti</h2>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Utente</th>
                    <th>Premio</th>
                    <th>LP</th>
                    <th>Codice</th>
                  </tr>
                </thead>
                <tbody>
                  {redemptions.map((row) => (
                    <tr key={row.id}>
                      <td>{new Date(row.createdAt).toLocaleString("it-IT")}</td>
                      <td>{formatUser(row.user)}</td>
                      <td>{row.reward.name}</td>
                      <td>-{row.costLp}</td>
                      <td><code>{row.code || "—"}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === "fanta" ? (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Fanta Rewards</h2>
            <button
              className={styles.btnPrimary}
              onClick={() => setEditingRule({ key: "", title: "", scope: "MATCHDAY", rewardXp: 0, rewardLp: 0, enabled: false })}
              type="button"
            >
              <Plus size={16} /> Nuova regola
            </button>
          </div>
          <p className={styles.sub}>Nessuna regola è attiva di default. Il Fanta (budget e punti) non viene modificato.</p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Regola</th>
                  <th>Scope</th>
                  <th>XP</th>
                  <th>LP</th>
                  <th>Stato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {fantaRules.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", color: "#8a9fc4" }}>Nessuna regola Fanta configurata.</td>
                  </tr>
                ) : (
                  fantaRules.map((rule) => (
                    <tr key={rule.id}>
                      <td>{rule.title}</td>
                      <td>{rule.scope}{rule.placement ? ` · ${rule.placement}°` : ""}{rule.topN ? ` · top ${rule.topN}` : ""}</td>
                      <td>{rule.rewardXp}</td>
                      <td>{rule.rewardLp}</td>
                      <td>
                        <span className={rule.enabled ? styles.statusActive : styles.statusInactive}>
                          {rule.enabled ? "ON" : "OFF"}
                        </span>
                      </td>
                      <td>
                        <button className={styles.btnSecondary} onClick={() => setEditingRule(rule)} type="button">Modifica</button>
                        <button className={styles.btnDanger} onClick={() => void handleDeleteRule(rule.id)} type="button">Elimina</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {editingRule ? (
            <div className={styles.formGrid} style={{ marginTop: 24 }}>
              <div className={styles.formGroup}>
                <label>Chiave</label>
                <input className={styles.input} value={editingRule.key || ""} onChange={(e) => setEditingRule({ ...editingRule, key: e.target.value })} />
              </div>
              <div className={styles.formGroup}>
                <label>Titolo</label>
                <input className={styles.input} value={editingRule.title || ""} onChange={(e) => setEditingRule({ ...editingRule, title: e.target.value })} />
              </div>
              <div className={styles.formGroup}>
                <label>Placement</label>
                <input className={styles.input} type="number" value={editingRule.placement ?? ""} onChange={(e) => setEditingRule({ ...editingRule, placement: e.target.value === "" ? null : Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>Top N</label>
                <input className={styles.input} type="number" value={editingRule.topN ?? ""} onChange={(e) => setEditingRule({ ...editingRule, topN: e.target.value === "" ? null : Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>XP</label>
                <input className={styles.input} type="number" value={editingRule.rewardXp ?? 0} onChange={(e) => setEditingRule({ ...editingRule, rewardXp: Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>LP</label>
                <input className={styles.input} type="number" value={editingRule.rewardLp ?? 0} onChange={(e) => setEditingRule({ ...editingRule, rewardLp: Number(e.target.value) })} />
              </div>
              <div className={styles.formGroup}>
                <label>Attiva</label>
                <select className={styles.select} value={editingRule.enabled ? "true" : "false"} onChange={(e) => setEditingRule({ ...editingRule, enabled: e.target.value === "true" })}>
                  <option value="false">OFF</option>
                  <option value="true">ON</option>
                </select>
              </div>
              <div>
                <button className={styles.btnPrimary} onClick={() => void handleSaveRule()} type="button">Salva</button>
                <button className={styles.btnSecondary} onClick={() => setEditingRule(null)} type="button">Annulla</button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeTab === "transactions" ? (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Transazioni</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Utente</th>
                  <th>Tipo</th>
                  <th>Motivo</th>
                  <th>XP</th>
                  <th>LP</th>
                  <th>Data</th>
                  <th>Ref</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((row) => (
                  <tr key={row.id}>
                    <td>{formatUser(row.user)}</td>
                    <td>{row.sourceType}</td>
                    <td>{row.reason}</td>
                    <td>{row.xp ? `${row.xp > 0 ? "+" : ""}${row.xp}` : "—"}</td>
                    <td>{row.lp ? `${row.lp > 0 ? "+" : ""}${row.lp}` : "—"}</td>
                    <td>{new Date(row.createdAt).toLocaleString("it-IT")}</td>
                    <td>{row.reference || "—"}</td>
                    <td>{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 style={{ marginTop: 32 }}><History size={16} /> Correzione admin</h2>
          <div className={styles.formGrid}>
            <div className={styles.formGroup}>
              <label>Utente</label>
              <input
                className={styles.input}
                onChange={(e) => void searchAdjustUsers(e.target.value)}
                placeholder="Nome o email"
                value={adjustQuery}
              />
              {adjustMatches.length > 0 ? (
                <ul>
                  {adjustMatches.map((user) => (
                    <li key={user.id}>
                      <button
                        onClick={() => {
                          setAdjustUserId(user.id);
                          setAdjustQuery(formatUser(user));
                          setAdjustMatches([]);
                        }}
                        type="button"
                      >
                        {formatUser(user)}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className={styles.formGroup}>
              <label>XP</label>
              <input className={styles.input} type="number" value={adjustXp} onChange={(e) => setAdjustXp(Number(e.target.value))} />
            </div>
            <div className={styles.formGroup}>
              <label>LP</label>
              <input className={styles.input} type="number" value={adjustLp} onChange={(e) => setAdjustLp(Number(e.target.value))} />
            </div>
            <div className={styles.formGroup}>
              <label>Motivo</label>
              <input className={styles.input} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} />
            </div>
          </div>
          <button className={styles.btnPrimary} disabled={busy || !adjustUserId || !adjustReason} onClick={() => void handleAdjustment()} type="button">
            Applica correzione
          </button>
        </section>
      ) : null}
    </PageContainer>
  );
}
