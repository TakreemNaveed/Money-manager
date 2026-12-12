import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, SafeAreaView, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as QuickActions from 'expo-quick-actions';
import { useQuickActionCallback } from 'expo-quick-actions/hooks';
import { init, load, save, State, Tx, Cur } from './src/store';
import { byCat, fmt, insights, SPLIT } from './src/logic';
import { parseSms } from './src/parse';
import { readInbox } from './src/sms';

const ACC = '#0F6B57', INK = '#14211E', MUT = '#55645F', BG = '#F4F6F5', RED = '#B42318';
type Tab = 'home' | 'add' | 'loans' | 'insights' | 'settings';
const TABS: [Tab, keyof typeof Ionicons.glyphMap, string][] = [
  ['home', 'home-outline', 'Home'], ['add', 'add-circle-outline', 'Add'], ['loans', 'swap-horizontal-outline', 'Loans'],
  ['insights', 'bulb-outline', 'Insights'], ['settings', 'settings-outline', 'Settings'],
];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const monthKey = (t: number) => new Date(t).getFullYear() * 12 + new Date(t).getMonth();

export default function App() {
  const [s, setS] = useState<State>(init);
  const [tab, setTab] = useState<Tab>('home');
  const [ready, setReady] = useState(false);
  const upd = useCallback((f: (x: State) => State) => setS((p) => { const n = f(p); save(n); return n; }), []);

  const scan = useCallback(async (st: State) => {
    const msgs = await readInbox(st.lastScan || Date.now() - 30 * 864e5);
    const add: Tx[] = [];
    for (const m of msgs) {
      if (st.seen.includes(m.id)) continue;
      const p = parseSms(m.body);
      if (p) add.push({ id: 's' + m.id, amt: p.amt, kind: p.kind, cat: p.cat, note: p.merchant, date: m.date, src: 'sms' });
    }
    upd((x) => ({ ...x, pending: [...x.pending, ...add], seen: [...x.seen, ...msgs.map((m) => m.id)].slice(-2000), lastScan: Date.now() }));
    return add.length;
  }, [upd]);

  useEffect(() => { load().then((st) => { setS(st); setReady(true); scan(st); }); }, [scan]);
  useEffect(() => { QuickActions.setItems([{ id: 'add', title: 'Add expense', icon: Platform.OS === 'ios' ? 'compose' : undefined, params: { href: '/' } }]).catch(() => {}); }, []);
  useQuickActionCallback((a) => { if (a?.id === 'add') setTab('add'); });

  if (!ready) return <SafeAreaView style={st.root} />;
  const c = s.cur;
  return (
    <SafeAreaView style={st.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        {tab === 'home' && <Home s={s} upd={upd} />}
        {tab === 'add' && <Add s={s} upd={upd} done={() => setTab('home')} />}
        {tab === 'loans' && <Loans s={s} upd={upd} />}
        {tab === 'insights' && <Insights s={s} />}
        {tab === 'settings' && <Settings s={s} upd={upd} scan={() => scan(s).then((n) => Alert.alert('SMS scan', n ? `${n} new transactions to review on Home.` : 'No new bank messages found.'))} />}
      </ScrollView>
      <View style={st.tabs}>
        {TABS.map(([k, ic, l]) => (
          <Pressable key={k} onPress={() => setTab(k)} accessibilityLabel={l} style={st.tab}>
            <Ionicons name={ic} size={24} color={tab === k ? ACC : MUT} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: tab === k ? ACC : MUT }}>{l}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
type P = { s: State; upd: (f: (x: State) => State) => void };

const Card = ({ children }: { children: React.ReactNode }) => <View style={st.card}>{children}</View>;
const H = ({ t }: { t: string }) => <Text style={st.h1}>{t}</Text>;
const Btn = ({ t, on, ghost }: { t: string; on: () => void; ghost?: boolean }) => (
  <Pressable onPress={on} style={[st.btn, ghost && { backgroundColor: '#fff', borderWidth: 1, borderColor: '#C9D3CF' }]}>
    <Text style={{ color: ghost ? INK : '#fff', fontWeight: '700', fontSize: 15 }}>{t}</Text>
  </Pressable>
);
const Chip = ({ t, on, sel }: { t: string; on: () => void; sel: boolean }) => (
  <Pressable onPress={on} style={[st.chip, sel && { backgroundColor: '#DDEFE9', borderColor: ACC }]}><Text style={{ fontWeight: '600', color: INK }}>{t}</Text></Pressable>
);

function Home({ s, upd }: P) {
  const now = Date.now(), m = monthKey(now), c = s.cur;
  const cats = byCat(s.tx, m), spent = Object.values(cats).reduce((a, b) => a + b, 0);
  const inc = s.tx.filter((t) => t.kind === 'income' && monthKey(t.date) === m).reduce((a, t) => a + t.amt, 0);
  const take = (t: Tx, ok: boolean) => upd((x) => ({ ...x, pending: x.pending.filter((p) => p.id !== t.id), tx: ok ? [t, ...x.tx] : x.tx }));
  return (<>
    <H t="My Spending" />
    <Card>
      <Text style={st.mut}>Spent this month</Text>
      <Text style={st.big}>{fmt(spent, c)}</Text>
      <Text style={st.mut}>Income {fmt(inc, c)} · Left to spend {fmt(Math.max(0, s.salary * 0.8 - spent), c)}</Text>
    </Card>
    {s.pending.length > 0 && (
      <Card>
        <Text style={st.h2}>From your bank SMS ({s.pending.length})</Text>
        {s.pending.slice(0, 5).map((t) => (
          <View key={t.id} style={st.row}>
            <View style={{ flex: 1 }}><Text style={st.b}>{t.note}</Text><Text style={st.mut}>{t.cat} · {new Date(t.date).toDateString()}</Text></View>
            <Text style={[st.b, { marginRight: 8, color: t.kind === 'income' ? ACC : INK }]}>{t.kind === 'income' ? '+' : '-'}{fmt(t.amt, c)}</Text>
            <Pressable accessibilityLabel="Skip" onPress={() => take(t, false)} style={st.ic}><Ionicons name="close" size={20} color={MUT} /></Pressable>
            <Pressable accessibilityLabel="Add" onPress={() => take(t, true)} style={st.ic}><Ionicons name="checkmark" size={20} color={ACC} /></Pressable>
          </View>
        ))}
      </Card>
    )}
    <Text style={st.h2}>By category</Text>
    <Card>
      {Object.keys(cats).length === 0 && <Text style={st.mut}>No spending yet. Tap Add to log your first expense.</Text>}
      {Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
        const lim = SPLIT[k] ? s.salary * SPLIT[k] : 0, over = lim > 0 && v > lim;
        return (<View key={k} style={{ gap: 4 }}>
          <View style={st.row}><Text style={[st.b, { flex: 1 }]}>{k}</Text><Text style={[st.b, over && { color: RED }]}>{fmt(v, c)}{lim ? ` / ${fmt(lim, c)}` : ''}</Text></View>
          <View style={st.track}><View style={{ height: 6, borderRadius: 3, backgroundColor: over ? RED : ACC, width: `${Math.min(100, lim ? (v / lim) * 100 : (v / spent) * 100)}%` }} /></View>
        </View>);
      })}
    </Card>
    <Text style={st.h2}>Recent</Text>
    <Card>
      {s.tx.length === 0 && <Text style={st.mut}>Nothing here yet.</Text>}
      {s.tx.slice(0, 8).map((t) => (
        <Pressable key={t.id} style={st.row} onLongPress={() => Alert.alert('Delete this entry?', t.note, [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => upd((x) => ({ ...x, tx: x.tx.filter((y) => y.id !== t.id) })) }])}>
          <View style={{ flex: 1 }}><Text style={st.b}>{t.note || t.cat}</Text><Text style={st.mut}>{t.cat}{t.src === 'sms' ? ' · SMS' : ''} · {new Date(t.date).toLocaleDateString()}</Text></View>
          <Text style={[st.b, { color: t.kind === 'income' ? ACC : INK }]}>{t.kind === 'income' ? '+' : '-'}{fmt(t.amt, c)}</Text>
        </Pressable>
      ))}
    </Card>
  </>);
}

function Add({ s, upd, done }: P & { done: () => void }) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [amt, setAmt] = useState(''), [note, setNote] = useState(''), [cat, setCat] = useState('Groceries'), [nc, setNc] = useState('');
  const go = () => {
    const a = parseFloat(amt.replace(/,/g, ''));
    if (!(a > 0)) return Alert.alert('Enter an amount', 'Type the amount you spent or received.');
    upd((x) => ({ ...x, tx: [{ id: uid(), amt: a, kind, cat: kind === 'income' ? 'Income' : cat, note, date: Date.now(), src: 'manual' }, ...x.tx] }));
    done();
  };
  return (<>
    <H t="Add transaction" />
    <View style={{ flexDirection: 'row', gap: 8 }}>{(['expense', 'income'] as const).map((k) => <Chip key={k} t={k === 'expense' ? 'Expense' : 'Income'} sel={kind === k} on={() => setKind(k)} />)}</View>
    <Text style={st.mut}>Amount ({s.cur})</Text>
    <TextInput autoFocus keyboardType="numeric" value={amt} onChangeText={setAmt} placeholder="0" style={[st.input, { fontSize: 34, fontWeight: '700' }]} />
    {kind === 'expense' && (<>
      <Text style={st.mut}>Category</Text>
      <View style={st.wrap}>{s.cats.map((k) => <Chip key={k} t={k} sel={cat === k} on={() => setCat(k)} />)}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={nc} onChangeText={setNc} placeholder="New category" style={[st.input, { flex: 1 }]} />
        <Btn ghost t="Add" on={() => { const n = nc.trim(); if (n && !s.cats.includes(n)) { upd((x) => ({ ...x, cats: [...x.cats, n] })); setCat(n); } setNc(''); }} />
      </View>
    </>)}
    <Text style={st.mut}>Note</Text>
    <TextInput value={note} onChangeText={setNote} placeholder="Weekly groceries" style={st.input} />
    <Btn t="Save" on={go} />
  </>);
}

function Loans({ s, upd }: P) {
  const [who, setWho] = useState(''), [amt, setAmt] = useState(''), [dir, setDir] = useState<'lent' | 'borrowed'>('lent'), [due, setDue] = useState('');
  const open = s.loans.filter((l) => !l.settled), c = s.cur;
  const tot = (d: string) => open.filter((l) => l.dir === d).reduce((a, l) => a + l.amt, 0);
  const add = () => {
    const a = parseFloat(amt.replace(/,/g, ''));
    if (!who.trim() || !(a > 0)) return Alert.alert('Missing details', 'Enter a name and an amount.');
    const dd = due ? Date.parse(due) : NaN;
    if (due && isNaN(dd)) return Alert.alert('Check the date', 'Use the format YYYY-MM-DD, for example 2027-01-15.');
    upd((x) => ({ ...x, loans: [{ id: uid(), who: who.trim(), amt: a, dir, date: Date.now(), due: isNaN(dd) ? undefined : dd, settled: false }, ...x.loans] }));
    setWho(''); setAmt(''); setDue('');
  };
  return (<>
    <H t="Lent & borrowed" />
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={[st.card, { flex: 1 }]}><Text style={st.mut}>Owed to you</Text><Text style={[st.h2, { color: ACC }]}>{fmt(tot('lent'), c)}</Text></View>
      <View style={[st.card, { flex: 1 }]}><Text style={st.mut}>You owe</Text><Text style={[st.h2, { color: RED }]}>{fmt(tot('borrowed'), c)}</Text></View>
    </View>
    <Card>
      <View style={{ flexDirection: 'row', gap: 8 }}><Chip t="I lent" sel={dir === 'lent'} on={() => setDir('lent')} /><Chip t="I borrowed" sel={dir === 'borrowed'} on={() => setDir('borrowed')} /></View>
      <TextInput value={who} onChangeText={setWho} placeholder="Name" style={st.input} />
      <TextInput value={amt} onChangeText={setAmt} placeholder={`Amount (${c})`} keyboardType="numeric" style={st.input} />
      <TextInput value={due} onChangeText={setDue} placeholder="Due date, optional (YYYY-MM-DD)" style={st.input} />
      <Btn t="Save" on={add} />
    </Card>
    <Card>
      {open.length === 0 && <Text style={st.mut}>No open loans.</Text>}
      {open.map((l) => (
        <View key={l.id} style={st.row}>
          <View style={{ flex: 1 }}><Text style={st.b}>{l.who}</Text><Text style={[st.mut, !!l.due && l.due < Date.now() && { color: RED }]}>{l.dir === 'lent' ? 'Owes you' : 'You owe'} {fmt(l.amt, c)}{l.due ? ` · due ${new Date(l.due).toLocaleDateString()}` : ''}</Text></View>
          <Btn ghost t="Settled" on={() => upd((x) => ({ ...x, loans: x.loans.map((y) => (y.id === l.id ? { ...y, settled: true } : y)) }))} />
        </View>
      ))}
    </Card>
  </>);
}

const Insights = ({ s }: { s: State }) => (<>
  <H t="Monthly insights" />
  {insights(s.tx, s.loans, s.salary, s.cur).map((t, i) => <Card key={i}><View style={st.row}><Ionicons name="bulb-outline" size={22} color={ACC} /><Text style={[st.b, { flex: 1, marginLeft: 10, fontWeight: '500' }]}>{t}</Text></View></Card>)}
</>);

function Settings({ s, upd, scan }: P & { scan: () => void }) {
  const [sal, setSal] = useState(String(s.salary));
  return (<>
    <H t="Settings" />
    <Text style={st.mut}>Currency</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>{(['PKR', 'USD'] as Cur[]).map((k) => <Chip key={k} t={k === 'PKR' ? 'PKR (Rs)' : 'USD ($)'} sel={s.cur === k} on={() => upd((x) => ({ ...x, cur: k }))} />)}</View>
    <Text style={st.mut}>Monthly salary (limits use a 50/30/20 split)</Text>
    <TextInput value={sal} onChangeText={setSal} keyboardType="numeric" onEndEditing={() => { const n = parseFloat(sal.replace(/,/g, '')); if (n > 0) upd((x) => ({ ...x, salary: n })); }} style={st.input} />
    <Btn ghost t="Scan bank SMS now" on={scan} />
    <Btn ghost t="Back up / export data" on={() => Share.share({ message: JSON.stringify({ tx: s.tx, loans: s.loans, salary: s.salary, cur: s.cur }) })} />
    <Text style={st.mut}>Everything stays on this phone. SMS are read on the device and never sent anywhere.</Text>
  </>);
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  h1: { fontSize: 26, fontWeight: '700', color: INK }, h2: { fontSize: 17, fontWeight: '700', color: INK },
  b: { fontSize: 15, fontWeight: '600', color: INK }, mut: { fontSize: 13, color: MUT }, big: { fontSize: 34, fontWeight: '700', color: INK },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  ic: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#E4EBE8' },
  input: { height: 48, borderWidth: 1, borderColor: '#C9D3CF', borderRadius: 12, paddingHorizontal: 14, fontSize: 16, backgroundColor: '#fff', color: INK },
  btn: { height: 48, borderRadius: 14, backgroundColor: ACC, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  chip: { height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: '#C9D3CF', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabs: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E1E7E4', paddingVertical: 8 },
  tab: { minWidth: 60, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
