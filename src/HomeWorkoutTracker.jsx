import { supabase } from "./supabaseClient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";

// --- Phone-friendly, offline-first workout tracker (localStorage) ---
// Features:
// - Day plan + checklists
// - Sets/Reps/Weight + rounds tracking
// - PR tracking (best weight for reps)
// - Timer + minutes logging
// - In-app reminders (stand/move) + optional browser notifications
// - Measurements chart

const STORAGE_KEY = "yoselin_home_workout_tracker_v2";
// Mobile-safe ID helper (fallback if crypto.randomUUID isn't available)
const uid = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
};

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatPretty = (iso) => {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};

const defaultEquipment = [
  { id: "db5", name: "Dumbbells", weight: 5, unit: "lb" },
  { id: "db8", name: "Dumbbells", weight: 8, unit: "lb" },
  { id: "db10", name: "Dumbbells", weight: 10, unit: "lb" },
  { id: "kb10", name: "Kettlebell", weight: 10, unit: "lb" },
  { id: "plate10", name: "Plate", weight: 10, unit: "lb" },
  { id: "bw", name: "Bodyweight", weight: 0, unit: "" },
];

const plan = {
  Monday: {
    title: "Lower Body (Glute & Thigh Sculpt)",
    icon: "lower",
    warmup: [
      { name: "Bodyweight squats", target: "20" },
      { name: "Glute bridges", target: "20" },
      { name: "Light punches (bag)", target: "1 min" },
    ],
    blocks: [
      {
        name: "Main (3–4 rounds)",
        exercises: [
          { name: "Goblet Squat", target: "12 reps", suggested: "10 lb KB or 10 lb DB" },
          { name: "Romanian Deadlift", target: "12 reps", suggested: "10 lb DBs" },
          { name: "Reverse Lunge", target: "10/leg", suggested: "8 lb DBs" },
          { name: "Glute Bridge Hold", target: "30 sec", suggested: "Bodyweight" },
        ],
      },
      {
        name: "Finisher",
        exercises: [
          {
            name: "Punching bag intervals",
            target: "1 min on / 30 sec rest × 3",
            suggested: "Air bag",
          },
        ],
      },
    ],
  },
  Tuesday: {
    title: "Upper Body + Core Tightening",
    icon: "upper",
    warmup: [
      { name: "Arm circles", target: "30 sec" },
      { name: "Light shadow boxing", target: "1–2 min" },
    ],
    blocks: [
      {
        name: "Main (3 rounds)",
        exercises: [
          { name: "Shoulder Press", target: "10 reps", suggested: "8–10 lb DBs" },
          { name: "Bent-Over Row", target: "12 reps", suggested: "10 lb DBs" },
          { name: "Push-ups", target: "8–12", suggested: "Knees or full" },
          { name: "Russian Twists", target: "20", suggested: "10 lb plate" },
          { name: "Plank", target: "30 sec", suggested: "Bodyweight" },
        ],
      },
      {
        name: "Finisher",
        exercises: [{ name: "Punching bag", target: "2 min moderate", suggested: "Air bag" }],
      },
    ],
  },
  Wednesday: {
    title: "Light Movement + Stretch",
    icon: "move",
    warmup: [],
    blocks: [
      {
        name: "Option A",
        exercises: [
          { name: "Walk", target: "20–30 min", suggested: "Comfortable pace" },
          { name: "Hip flexor stretch", target: "1 min/side", suggested: "Mat" },
          { name: "Hamstring stretch", target: "1 min/side", suggested: "Mat" },
        ],
      },
      {
        name: "Option B",
        exercises: [{ name: "Light punching", target: "10–15 min easy", suggested: "Air bag" }],
      },
    ],
  },
  Thursday: {
    title: "Lower Body + Core Deep Work",
    icon: "lower",
    warmup: [
      { name: "Glute bridges", target: "20" },
      { name: "Bodyweight good mornings", target: "15" },
    ],
    blocks: [
      {
        name: "Main (3–4 rounds)",
        exercises: [
          { name: "Kettlebell Deadlift", target: "12 reps", suggested: "10 lb KB" },
          { name: "Step-Back Lunge", target: "10/leg", suggested: "10 lb DBs (or bodyweight)" },
          { name: "Sumo Squat", target: "12 reps", suggested: "10 lb plate" },
          { name: "Bicycle Crunches", target: "20", suggested: "Mat" },
          { name: "Glute Kickbacks", target: "15/side", suggested: "Mat" },
        ],
      },
      {
        name: "Finisher",
        exercises: [{ name: "Punching intervals", target: "1 min on / 30 sec rest × 4", suggested: "Air bag" }],
      },
    ],
  },
  Friday: {
    title: "Upper Body Sculpt + Conditioning",
    icon: "upper",
    warmup: [
      { name: "Shoulder rolls", target: "30 sec" },
      { name: "Light bag punches", target: "1 min" },
    ],
    blocks: [
      {
        name: "Main (3 rounds)",
        exercises: [
          { name: "Bicep Curls", target: "12 reps", suggested: "8–10 lb DBs" },
          { name: "Overhead Tricep Extension", target: "12 reps", suggested: "1 DB" },
          { name: "Lateral Raises", target: "12 reps", suggested: "5–8 lb DBs" },
          { name: "Mountain Climbers", target: "30 sec", suggested: "Mat" },
          { name: "Plank Shoulder Taps", target: "20 taps", suggested: "Mat" },
        ],
      },
      {
        name: "Intervals",
        exercises: [{ name: "Punching bag", target: "30 sec hard / 30 sec easy × 6–10", suggested: "Air bag" }],
      },
    ],
  },
  Saturday: {
    title: "Long Walk / Dance / Light Bag",
    icon: "move",
    warmup: [],
    blocks: [
      {
        name: "Pick one",
        exercises: [
          { name: "Walk", target: "45 min", suggested: "Outside or treadmill" },
          { name: "Dance workout", target: "20–30 min", suggested: "Any" },
          { name: "Bag session", target: "15–20 min steady", suggested: "Air bag" },
        ],
      },
    ],
  },
  Sunday: {
    title: "Rest",
    icon: "rest",
    warmup: [],
    blocks: [{ name: "Recovery", exercises: [{ name: "Gentle stretch", target: "10–15 min", suggested: "Mat" }] }],
  },
};

function iconFor(type) {
  if (type === "lower") return <Dumbbell className="h-4 w-4" />;
  if (type === "upper") return <Dumbbell className="h-4 w-4" />;
  if (type === "move") return <Flame className="h-4 w-4" />;
  if (type === "rest") return <CheckCircle2 className="h-4 w-4" />;
  return <CalendarDays className="h-4 w-4" />;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function getDayNameFromISO(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { weekday: "long" });
}

function buildTemplateEntry(dayName, dateISO) {
  const p = plan[dayName];
  const exercises = [];
  const add = (ex, blockName) => {
    exercises.push({
      id: uid(),
      name: ex.name,
      block: blockName,
      target: ex.target || "",
      suggested: ex.suggested || "",
      done: false,
      collapsed: true,
      // tracking
      setsPlanned: "3",
      setsDone: [], // array of {reps, weightId, minutes}
      notes: "",
    });
  };

  p?.warmup?.forEach((w) => add({ name: w.name, target: w.target }, "Warm-up"));
  p?.blocks?.forEach((b) => b.exercises.forEach((ex) => add(ex, b.name)));

  return {
    id: uid(),
    date: dateISO,
    dayName,
    completed: false,
    durationMin: 0,
    roundsPlanned: dayName === "Wednesday" || dayName === "Saturday" || dayName === "Sunday" ? 1 : 3,
    roundsDone: 0,
    dayNotes: "",
    exercises,
  };
}

function eqLabel(eq) {
  if (!eq) return "";
  if (!eq.weight) return eq.name;
  return `${eq.name} ${eq.weight}${eq.unit}`;
}

function prKey(exName) {
  return exName.toLowerCase().trim();
}

function bestPR(prs, exName) {
  const k = prKey(exName);
  return prs[k] || null;
}

function isNotifSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

function canSendNotif() {
  return isNotifSupported() && Notification.permission === "granted";
}

export default function HomeWorkoutTracker() {
  const [activeDate, setActiveDate] = useState(todayISO());

  // Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerStart, setTimerStart] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Reminders
  const [reminderOpen, setReminderOpen] = useState(false);
  const reminderIntervalRef = useRef(null);

const [session, setSession] = useState(null);
const [cloudStatus, setCloudStatus] = useState("offline"); // offline | loading | synced | error
const skipNextCloudSaveRef = useRef(false);
const saveTimerRef = useRef(null); // (we’ll use this when we add autosave)

	  const [state, setState] = useState(() => {
  const loaded = typeof window !== "undefined" ? loadState() : null;
  if (loaded) return loaded;

  const iso = todayISO();
  const dayName = getDayNameFromISO(iso);

  const initial = {
    equipment: defaultEquipment,
    logs: {},
    measurements: [],
    prs: {},
    reminders: {
      enabled: true,
      intervalMin: 120,
      startHour: 9,
      endHour: 21,
      useBrowserNotifications: false,
      lastFiredAt: null,
    },
  };

  initial.logs[iso] = buildTemplateEntry(dayName, iso);
  return initial;
});
    
  useEffect(() => {
    saveState(state);
  }, [state]);
// --- Auth session ---
useEffect(() => {
  supabase.auth.getSession().then(({ data }) => {
    setSession(data.session);
  });

  const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
    setSession(s);
  });

  return () => sub.subscription.unsubscribe();
}, []);

// --- Cloud load / seed ---
useEffect(() => {
  const userId = session?.user?.id;
  if (!userId) {
    setCloudStatus("offline");
    return;
  }

  (async () => {
    setCloudStatus("loading");

    const { data, error } = await supabase
      .from("workout_state")
      .select("state")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("Cloud load error:", error);
      setCloudStatus("error");
      return;
    }

    if (data?.state) {
      skipNextCloudSaveRef.current = true;
      setState(data.state);
      setCloudStatus("synced");
      return;
    }

    const { error: seedError } = await supabase
      .from("workout_state")
      .upsert({ user_id: userId, state, updated_at: new Date().toISOString() });

    if (seedError) {
      console.error("Cloud seed error:", seedError);
      setCloudStatus("error");
    } else {
      setCloudStatus("synced");
    }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [session?.user?.id]);

const entry = useMemo(() => {
  if (state.logs[activeDate]) return state.logs[activeDate];
  const dayName = getDayNameFromISO(activeDate);
  return buildTemplateEntry(dayName, activeDate);
}, [state.logs, activeDate]);
useEffect(() => {
  supabase.auth.getSession().then(({ data }) => {
    setSession(data.session);
  });

  const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
    setSession(s);
  });

  
  return () => sub.subscription.unsubscribe();
}, []);
  
// --- Cloud load / seed ---
useEffect(() => {
  const userId = session?.user?.id;
  if (!userId) {
    setCloudStatus("offline");
    return;
  }

  (async () => {
    setCloudStatus("loading");

    const { data, error } = await supabase
      .from("workout_state")
      .select("state")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("Cloud load error:", error);
      setCloudStatus("error");
      return;
    }

    if (data?.state) {
      skipNextCloudSaveRef.current = true;
      setState(data.state);
      setCloudStatus("synced");
      return;
    }

    const { error: seedError } = await supabase
      .from("workout_state")
      .upsert({ user_id: userId, state, updated_at: new Date().toISOString() });

    if (seedError) {
      console.error("Cloud seed error:", seedError);
      setCloudStatus("error");
    } else {
      setCloudStatus("synced");
    }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [session?.user?.id]);
  useEffect(() => {
    setState((s) => {
      if (s.logs[activeDate]) return s;
      return { ...s, logs: { ...s.logs, [activeDate]: entry } };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDate]);

  // timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const iv = setInterval(() => setElapsedSec((e) => e + 1), 1000);
    return () => clearInterval(iv);
  }, [timerRunning]);

  const weekProgress = useMemo(() => {
    const d = new Date(activeDate + "T00:00:00");
    const day = d.getDay(); // Sun=0
    const diffToMon = day === 0 ? -6 : 1 - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diffToMon);

    const dates = [];
    for (let i = 0; i < 7; i++) {
      const x = new Date(monday);
      x.setDate(monday.getDate() + i);
      dates.push(x.toISOString().slice(0, 10));
    }

    const completed = dates.filter((iso) => state.logs[iso]?.completed).length;
    return { dates, completed, pct: Math.round((completed / 7) * 100) };
  }, [state.logs, activeDate]);

  const chartData = useMemo(() => {
    return [...state.measurements]
      .sort((a, b) => (a.date > b.date ? 1 : -1))
      .slice(-20)
      .map((m) => ({
        date: m.date.slice(5),
        weight: m.weight ? Number(m.weight) : null,
        waist: m.waist ? Number(m.waist) : null,
      }));
  }, [state.measurements]);

  const updateEntry = (patch) => {
    setState((s) => ({
      ...s,
      logs: {
        ...s.logs,
        [activeDate]: { ...(s.logs[activeDate] || entry), ...patch },
      },
    }));
  };

  const updateExercise = (id, patch) => {
    const cur = state.logs[activeDate] || entry;
    updateEntry({
      exercises: cur.exercises.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
    });
  };

  const startTimer = () => {
    setTimerStart(Date.now());
    setElapsedSec(0);
    setTimerRunning(true);
  };

  const stopTimer = () => {
    setTimerRunning(false);
    if (!timerStart) return;
    const mins = (Date.now() - timerStart) / 1000 / 60;
    const cur = state.logs[activeDate] || entry;
    updateEntry({ durationMin: Math.round((cur.durationMin + mins) * 10) / 10 });
    setTimerStart(null);
    setElapsedSec(0);
  };

  const toggleCompleteDay = () => {
    const cur = state.logs[activeDate] || entry;
    updateEntry({ completed: !cur.completed });
  };

  const addCustomExercise = (name) => {
    const cur = state.logs[activeDate] || entry;
    updateEntry({
      exercises: [
        ...cur.exercises,
        {
          id: uid(),
          name,
          block: "Custom",
          target: "",
          suggested: "",
          done: false,
          collapsed: false,
          setsPlanned: "3",
          setsDone: [],
          notes: "",
        },
      ],
    });
  };

  const deleteExercise = (id) => {
    const cur = state.logs[activeDate] || entry;
    updateEntry({ exercises: cur.exercises.filter((x) => x.id !== id) });
  };

  const addSet = (exId) => {
    const cur = state.logs[activeDate] || entry;
    const ex = cur.exercises.find((x) => x.id === exId);
    if (!ex) return;
    const nextSet = { reps: "", weightId: "", minutes: "" };
    updateExercise(exId, { setsDone: [...(ex.setsDone || []), nextSet], collapsed: false });
  };

  const updateSet = (exId, idx, patch) => {
    const cur = state.logs[activeDate] || entry;
    const ex = cur.exercises.find((x) => x.id === exId);
    if (!ex) return;
    const sets = [...(ex.setsDone || [])];
    sets[idx] = { ...sets[idx], ...patch };
    updateExercise(exId, { setsDone: sets });
  };

  const deleteSet = (exId, idx) => {
    const cur = state.logs[activeDate] || entry;
    const ex = cur.exercises.find((x) => x.id === exId);
    if (!ex) return;
    const sets = [...(ex.setsDone || [])].filter((_, i) => i !== idx);
    updateExercise(exId, { setsDone: sets });
  };

  const autoDoneIfHasSets = (ex) => {
    const sets = ex.setsDone || [];
    return sets.length > 0;
  };

  const finalizeExercise = (ex) => {
    // compute best set weight for reps
    const eqMap = Object.fromEntries(state.equipment.map((e) => [e.id, e]));
    let best = null;
    for (const s of ex.setsDone || []) {
      const reps = Number(s.reps || 0);
      const eq = eqMap[s.weightId];
      const w = eq?.weight ? Number(eq.weight) : 0;
      if (!reps) continue;
      const score = w * 1000 + reps; // prioritize weight then reps
      if (!best || score > best.score) best = { score, reps, w };
    }
    if (best && best.w > 0) {
      const prev = bestPR(state.prs, ex.name);
      const improved = !prev || best.w > prev.bestWeight || (best.w === prev.bestWeight && best.reps > prev.reps);
      if (improved) {
        setState((st) => ({
          ...st,
          prs: {
            ...st.prs,
            [prKey(ex.name)]: { bestWeight: best.w, reps: best.reps, date: activeDate },
          },
        }));
      }
    }
  };

  const finishRound = () => {
    const cur = state.logs[activeDate] || entry;
    updateEntry({ roundsDone: Math.min(cur.roundsPlanned, (cur.roundsDone || 0) + 1) });
  };

  const resetAll = () => {
    const iso = todayISO();
    const dayName = getDayNameFromISO(iso);
    const initial = {
      equipment: defaultEquipment,
      logs: { [iso]: buildTemplateEntry(dayName, iso) },
      measurements: [],
      prs: {},
      reminders: {
        enabled: true,
        intervalMin: 120,
        startHour: 9,
        endHour: 21,
        useBrowserNotifications: false,
        lastFiredAt: null,
      },
    };
    setState(initial);
    setActiveDate(iso);
    setTimerRunning(false);
    setTimerStart(null);
    setElapsedSec(0);
  };

  // --- Reminders engine ---
  useEffect(() => {
    const r = state.reminders;
    if (!r?.enabled) return;

    const clear = () => {
      if (reminderIntervalRef.current) {
        clearInterval(reminderIntervalRef.current);
        reminderIntervalRef.current = null;
      }
    };

    const fire = () => {
      const now = new Date();
      const hour = now.getHours();
      if (hour < r.startHour || hour >= r.endHour) return;

      // avoid firing too frequently
      const last = r.lastFiredAt ? new Date(r.lastFiredAt).getTime() : 0;
      const sinceMin = (Date.now() - last) / 1000 / 60;
      if (last && sinceMin < Math.max(1, r.intervalMin - 1)) return;

      setReminderOpen(true);
      setState((s) => ({
        ...s,
        reminders: { ...s.reminders, lastFiredAt: new Date().toISOString() },
      }));

      if (r.useBrowserNotifications && canSendNotif()) {
        try {
          new Notification("Move break", {
            body: "Stand 3 min + 20 squats + hip flexor stretch",
          });
        } catch {
          // ignore
        }
      }
    };

    clear();
    reminderIntervalRef.current = setInterval(fire, Math.max(1, r.intervalMin) * 60 * 1000);

    // also do a quick check on mount
    const t = setTimeout(fire, 10_000);

    return () => {
      clear();
      clearTimeout(t);
    };
  }, [state.reminders]);

  const requestNotifications = async () => {
    if (!isNotifSupported()) return false;
    try {
      const res = await Notification.requestPermission();
      return res === "granted";
    } catch {
      return false;
    }
  };

  // quick dates carousel (phone-friendly)
  const quickDates = useMemo(() => {
    const base = new Date(activeDate + "T00:00:00");
    return Array.from({ length: 9 }).map((_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() - (4 - i));
      return d.toISOString().slice(0, 10);
    });
  }, [activeDate]);

  const currentDayPlan = plan[entry.dayName] || { title: "Custom Day", icon: "" };

  const doneCount = useMemo(() => {
    const exs = entry.exercises || [];
    const done = exs.filter((ex) => ex.done || autoDoneIfHasSets(ex)).length;
    return { done, total: exs.length, pct: exs.length ? Math.round((done / exs.length) * 100) : 0 };
  }, [entry.exercises]);

  const headerDoneLabel = entry.completed ? "Completed" : "In progress";

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      {/* Top header (sticky on phone) */}
      <div className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3 md:px-8 md:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="rounded-2xl">Offline</Badge>
                <Badge variant="secondary" className="rounded-2xl truncate">
                  DB 5/8/10 • KB 10 • Plate 10 • Bag
                </Badge>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="text-lg md:text-2xl font-semibold tracking-tight truncate">Workout Tracker</div>
                <Badge variant={entry.completed ? "secondary" : "outline"} className="rounded-2xl">
                  {headerDoneLabel}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {formatPretty(entry.date)} • {entry.dayName}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={activeDate}
                onChange={(e) => setActiveDate(e.target.value)}
                className="w-[150px] rounded-2xl hidden md:block"
              />

              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" className="rounded-2xl">
                    <Bell className="h-4 w-4 mr-2" />
                    Reminders
                  </Button>

                </SheetTrigger>
                <SheetContent side="right" className="w-[360px] sm:w-[420px]">
                  <SheetHeader>
                    <SheetTitle>Reminders</SheetTitle>
                  </SheetHeader>
                  <div className="mt-4 space-y-4">
                    <div className="rounded-2xl border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium">Move breaks</div>
                        <Checkbox
                          checked={!!state.reminders.enabled}
                          onCheckedChange={(v) =>
                            setState((s) => ({
                              ...s,
                              reminders: { ...s.reminders, enabled: !!v },
                            }))
                          }
                        />
                      </div>
                      <div className="text-xs text-muted-foreground">Stand 3 min + 20 squats + hip flexor stretch</div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="text-xs text-muted-foreground">Every (minutes)</div>
                        <Input
                          inputMode="numeric"
                          value={String(state.reminders.intervalMin)}
                          onChange={(e) =>
                            setState((s) => ({
                              ...s,
                              reminders: { ...s.reminders, intervalMin: Number(e.target.value || 0) },
                            }))
                          }
                          className="rounded-2xl"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs text-muted-foreground">Notify window</div>
                        <div className="flex gap-2">
                          <Input
                            inputMode="numeric"
                            value={String(state.reminders.startHour)}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                reminders: { ...s.reminders, startHour: Number(e.target.value || 0) },
                              }))
                            }
                            className="rounded-2xl"
                            placeholder="9"
                          />
                          <Input
                            inputMode="numeric"
                            value={String(state.reminders.endHour)}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                reminders: { ...s.reminders, endHour: Number(e.target.value || 0) },
                              }))
                            }
                            className="rounded-2xl"
                            placeholder="21"
                          />
                        </div>
                        <div className="text-[11px] text-muted-foreground">Hours in 24h time (9 to 21 = 9am–9pm)</div>
                      </div>
                    </div>

                    <div className="rounded-2xl border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium">Browser notifications</div>
                          <div className="text-xs text-muted-foreground">Optional pop-ups (phone support varies)</div>
                        </div>
                        <Checkbox
                          checked={!!state.reminders.useBrowserNotifications}
                          onCheckedChange={(v) =>
                            setState((s) => ({
                              ...s,
                              reminders: { ...s.reminders, useBrowserNotifications: !!v },
                            }))
                          }
                        />
                      </div>
                      <Button
                        variant="secondary"
                        className="rounded-2xl w-full"
                        onClick={async () => {
                          const ok = await requestNotifications();
                          if (!ok) {
                            alert("Notifications not enabled. You can still use in-app reminders.");
                          } else {
                            alert("Notifications enabled!");
                          }
                        }}
                      >
                        Enable notifications
                      </Button>
                      <div className="text-[11px] text-muted-foreground">
                        Tip: Keep the tab open for reminders to fire.
                      </div>
                    </div>

                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="outline" className="rounded-2xl w-full">
                          <RotateCcw className="h-4 w-4 mr-2" /> Reset everything
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="rounded-2xl">
                        <DialogHeader>
                          <DialogTitle>Reset everything?</DialogTitle>
                        </DialogHeader>
                        <p className="text-sm text-muted-foreground">This clears logs + measurements on this device.</p>
                        <div className="flex gap-2 justify-end">
                          <Button variant="outline" className="rounded-2xl">Cancel</Button>
                          <Button onClick={resetAll} className="rounded-2xl">Reset</Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </SheetContent>
              </Sheet>
{!session ? (
  <Button
    variant="outline"
    className="rounded-2xl"
    onClick={async () => {
      const email = prompt("Enter your email to receive a login link:");
      if (!email) return;

      const { error } = await supabase.auth.signInWithOtp({
  email,
  options: { emailRedirectTo: window.location.origin },
});

      if (error) alert(error.message);
      else alert("Check your email for the login link.");
    }}
  >
    Sign In
  </Button>
) : (
  <Button
    variant="outline"
    className="rounded-2xl"
    onClick={() => supabase.auth.signOut()}
  >
    Sign Out
  </Button>
)}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium truncate">{currentDayPlan.title}</div>
              <Badge className="rounded-2xl" variant="secondary">
                {doneCount.done}/{doneCount.total} done
              </Badge>
            </div>
            <Progress value={doneCount.pct} className="h-2 rounded-2xl" />
          </div>

          {/* phone date picker row */}
          <div className="mt-3 md:hidden">
            <Input
              type="date"
              value={activeDate}
              onChange={(e) => setActiveDate(e.target.value)}
              className="w-full rounded-2xl"
            />
          </div>

          {/* phone quick date chips */}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {quickDates.map((d) => (
              <Button
                key={d}
                variant={d === activeDate ? "default" : "outline"}
                onClick={() => setActiveDate(d)}
                className="rounded-2xl whitespace-nowrap"
              >
                {formatPretty(d)}
                {state.logs[d]?.completed ? <CheckCircle2 className="h-4 w-4 ml-2" /> : null}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Main */}
      <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="rounded-3xl shadow-sm lg:col-span-2">
            <CardContent className="p-4 md:p-6 space-y-4">
              <Tabs defaultValue="workout" className="w-full">
                <TabsList className="rounded-2xl w-full grid grid-cols-2">
                  <TabsTrigger value="workout" className="rounded-2xl">Workout</TabsTrigger>
                  <TabsTrigger value="notes" className="rounded-2xl">Notes</TabsTrigger>
                </TabsList>

                <TabsContent value="workout" className="mt-4 space-y-3">
                  {/* rounds + timer bar */}
                  <div className="rounded-2xl border p-3 md:p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Timer className="h-4 w-4 text-muted-foreground" />
                        <Badge variant="secondary" className="rounded-2xl">Today: {Math.round(entry.durationMin)} min</Badge>
                        {timerRunning ? (
                          <Badge className="rounded-2xl">Running: {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, "0")}</Badge>
                        ) : null}
                      </div>
                      {!timerRunning ? (
                        <Button onClick={startTimer} className="rounded-2xl">Start</Button>
                      ) : (
                        <Button onClick={stopTimer} variant="secondary" className="rounded-2xl">Stop</Button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm">
                        <span className="font-medium">Rounds</span>
                        <span className="text-muted-foreground"> • {entry.roundsDone}/{entry.roundsPlanned}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          className="rounded-2xl"
                          onClick={() => updateEntry({ roundsPlanned: Math.max(1, Number(entry.roundsPlanned || 3) - 1) })}
                        >
                          −
                        </Button>
                        <Button
                          variant="outline"
                          className="rounded-2xl"
                          onClick={() => updateEntry({ roundsPlanned: Math.min(6, Number(entry.roundsPlanned || 3) + 1) })}
                        >
                          +
                        </Button>
                        <Button className="rounded-2xl" onClick={finishRound}>
                          <Check className="h-4 w-4 mr-2" /> Finish round
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* exercise list */}
                  <div className="space-y-2">
                    {(entry.exercises || []).map((ex) => {
                      const pr = bestPR(state.prs, ex.name);
                      const autoDone = autoDoneIfHasSets(ex);
                      const isDone = ex.done || autoDone;
                      const setCount = (ex.setsDone || []).length;

                      return (
                        <div key={ex.id} className="rounded-2xl border overflow-hidden">
                          {/* header */}
                          <div
  role="button"
  tabIndex={0}
  className="w-full text-left p-3 md:p-4 flex items-start justify-between gap-3 cursor-pointer"
  onClick={() => updateExercise(ex.id, { collapsed: !ex.collapsed })}
  onKeyDown={(e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      updateExercise(ex.id, { collapsed: !ex.collapsed });
    }
  }}
>
                          
                            <div className="flex items-start gap-3">
                              <Checkbox
                                checked={!!ex.done}
                                onCheckedChange={(v) => updateExercise(ex.id, { done: !!v })}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div className="min-w-0">
                                <div className="font-medium flex items-center gap-2">
                                  <span className="truncate">{ex.name}</span>
                                  {isDone ? <Badge className="rounded-2xl" variant="secondary">Done</Badge> : null}
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  <span className="mr-2">{ex.block}</span>
                                  {ex.target ? <span className="mr-2">• Target: {ex.target}</span> : null}
                                  {ex.suggested ? <span className="truncate">• {ex.suggested}</span> : null}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <Badge variant="outline" className="rounded-2xl">Sets logged: {setCount}</Badge>
                                  {pr ? (
                                    <Badge variant="secondary" className="rounded-2xl flex items-center gap-1">
                                      <Trophy className="h-3.5 w-3.5" /> PR: {pr.bestWeight}lb × {pr.reps}
                                    </Badge>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {ex.collapsed ? (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronUp className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                          </div>

                          {/* body */}
                          {!ex.collapsed ? (
                            <div className="p-3 md:p-4 border-t space-y-3">
                              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                                <div className="text-sm text-muted-foreground">
                                  Planned sets: {ex.setsPlanned || "3"}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <Button className="rounded-2xl" onClick={() => addSet(ex.id)}>
                                    <Plus className="h-4 w-4 mr-2" /> Add set
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    className="rounded-2xl"
                                    onClick={() => finalizeExercise(ex)}
                                  >
                                    <Trophy className="h-4 w-4 mr-2" /> Check PR
                                  </Button>
                                  <Button
                                    variant="outline"
                                    className="rounded-2xl"
                                    onClick={() => deleteExercise(ex.id)}
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" /> Delete
                                  </Button>
                                </div>
                              </div>

                              {/* sets */}
                              <div className="space-y-2">
                                {(ex.setsDone || []).length === 0 ? (
                                  <div className="rounded-2xl bg-muted/40 p-3 text-sm text-muted-foreground">
                                    Add sets as you go. For bag work, use Minutes.
                                  </div>
                                ) : null}

                                {(ex.setsDone || []).map((s, idx) => (
                                  <div key={idx} className="rounded-2xl border p-3">
                                    <div className="flex items-center justify-between">
                                      <div className="text-sm font-medium">Set {idx + 1}</div>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="rounded-2xl"
                                        onClick={() => deleteSet(ex.id, idx)}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 mt-2">
                                      <div className="space-y-1">
                                        <div className="text-xs text-muted-foreground">Reps</div>
                                        <Input
                                          inputMode="numeric"
                                          value={s.reps}
                                          onChange={(e) => updateSet(ex.id, idx, { reps: e.target.value })}
                                          placeholder="12"
                                          className="rounded-2xl"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <div className="text-xs text-muted-foreground">Weight</div>
                                        <Select
                                          value={s.weightId}
                                          onValueChange={(v) => updateSet(ex.id, idx, { weightId: v })}
                                        >
                                          <SelectTrigger className="rounded-2xl">
                                            <SelectValue placeholder="Select" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {state.equipment.map((eq) => (
                                              <SelectItem key={eq.id} value={eq.id}>
                                                {eqLabel(eq)}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      <div className="space-y-1">
                                        <div className="text-xs text-muted-foreground">Minutes</div>
                                        <Input
                                          inputMode="numeric"
                                          value={s.minutes}
                                          onChange={(e) => updateSet(ex.id, idx, { minutes: e.target.value })}
                                          placeholder="0"
                                          className="rounded-2xl"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="space-y-1">
                                <div className="text-xs text-muted-foreground">Notes</div>
                                <Input
                                  value={ex.notes}
                                  onChange={(e) => updateExercise(ex.id, { notes: e.target.value })}
                                  placeholder="Felt strong / knee fine / next time heavier"
                                  className="rounded-2xl"
                                />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <AddExercise onAdd={addCustomExercise} />
                </TabsContent>

                <TabsContent value="notes" className="mt-4 space-y-3">
                  <div className="rounded-2xl border p-4 space-y-2">
                    <div className="text-sm font-medium">Day notes</div>
                    <Input
                      value={state.logs[activeDate]?.dayNotes || ""}
                      onChange={(e) => updateEntry({ dayNotes: e.target.value })}
                      placeholder="Energy, stress, sleep, cravings, mood…"
                      className="rounded-2xl"
                    />
                    <div className="text-xs text-muted-foreground">One sentence is enough.</div>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* sidebar */}
          <div className="space-y-6">
            <Card className="rounded-3xl shadow-sm">
              <CardContent className="p-5 md:p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">This week</div>
                    <div className="text-lg font-semibold">Consistency</div>
                  </div>
                  <Badge className="rounded-2xl">{weekProgress.completed}/7</Badge>
                </div>
                <Progress value={weekProgress.pct} className="h-3 rounded-2xl" />
                <div className="text-xs text-muted-foreground">Aim for 4/7. Anything above that is extra.</div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl shadow-sm">
              <CardContent className="p-5 md:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-muted-foreground">Measurements</div>
                    <div className="text-lg font-semibold">Progress</div>
                  </div>
                  <MeasurementDialog
                    onAdd={(m) =>
                      setState((s) => ({
                        ...s,
                        measurements: [...s.measurements.filter((x) => x.date !== m.date), m],
                      }))
                    }
                    defaultDate={activeDate}
                  />
                </div>

                {chartData.length ? (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" />
                        <YAxis />
                        <Tooltip />
                        <Line type="monotone" dataKey="weight" dot={false} />
                        <Line type="monotone" dataKey="waist" dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="rounded-2xl border p-4 text-sm text-muted-foreground">
                    Add your first measurement (weight and/or waist). Once a week is perfect.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-3xl shadow-sm">
              <CardContent className="p-5 md:p-6 space-y-3">
                <div className="text-sm text-muted-foreground">PRs</div>
                <div className="text-lg font-semibold">Best lifts</div>
                <div className="space-y-2">
                  {Object.entries(state.prs)
                    .sort((a, b) => (a[1].date < b[1].date ? 1 : -1))
                    .slice(0, 6)
                    .map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between text-sm">
                        <span className="truncate mr-2">{k}</span>
                        <span className="font-medium whitespace-nowrap">{v.bestWeight}lb × {v.reps}</span>
                      </div>
                    ))}
                  {Object.keys(state.prs).length === 0 ? (
                    <div className="text-sm text-muted-foreground">Your PR list will build as you log sets.</div>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Bottom action bar (phone) */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur md:hidden">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-2">
          <Button
            className="rounded-2xl flex-1"
            onClick={toggleCompleteDay}
            variant={entry.completed ? "secondary" : "default"}
          >
            <CheckCircle2 className="h-4 w-4 mr-2" /> {entry.completed ? "Uncomplete" : "Complete"}
          </Button>
          {!timerRunning ? (
            <Button className="rounded-2xl" onClick={startTimer}>
              <Timer className="h-4 w-4" />
            </Button>
          ) : (
            <Button className="rounded-2xl" variant="secondary" onClick={stopTimer}>
              <Timer className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Reminder popup */}
      <Dialog open={reminderOpen} onOpenChange={setReminderOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Move break</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-2xl border p-3">
              <div className="font-medium">Do this now (3–4 minutes)</div>
              <ul className="mt-2 text-sm text-muted-foreground space-y-1 list-disc pl-5">
                <li>Stand for 3 minutes</li>
                <li>20 bodyweight squats</li>
                <li>Hip flexor stretch (30–60 sec each side)</li>
              </ul>
            </div>
            <Button className="rounded-2xl w-full" onClick={() => setReminderOpen(false)}>
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddExercise({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-2xl w-full py-6 text-base">
          <Plus className="h-5 w-5 mr-2" /> Add custom exercise
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Add an exercise</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Hip thrusts, farmers carry, shadow boxing…"
            className="rounded-2xl"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="rounded-2xl" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-2xl"
              onClick={() => {
                const trimmed = name.trim();
                if (!trimmed) return;
                onAdd(trimmed);
                setName("");
                setOpen(false);
              }}
            >
              Add
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MeasurementDialog({ onAdd, defaultDate }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(defaultDate);
  const [weight, setWeight] = useState("");
  const [waist, setWaist] = useState("");
  const [hips, setHips] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => setDate(defaultDate), [defaultDate]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-2xl" variant="secondary">
          <Plus className="h-4 w-4 mr-2" /> Add
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Add measurement</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <div className="text-xs text-muted-foreground mb-1">Date</div>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-2xl" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Weight (lb)</div>
            <Input value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="260" className="rounded-2xl" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Waist (in)</div>
            <Input value={waist} onChange={(e) => setWaist(e.target.value)} placeholder="45" className="rounded-2xl" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Hips (in)</div>
            <Input value={hips} onChange={(e) => setHips(e.target.value)} placeholder="optional" className="rounded-2xl" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Notes</div>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="sleep, stress, cycle…" className="rounded-2xl" />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" className="rounded-2xl" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            className="rounded-2xl"
            onClick={() => {
              onAdd({ date, weight: weight.trim(), waist: waist.trim(), hips: hips.trim(), notes: notes.trim() });
              setOpen(false);
              setWeight("");
              setWaist("");
              setHips("");
              setNotes("");
            }}
          >
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
