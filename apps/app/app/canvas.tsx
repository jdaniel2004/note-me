import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Header } from '@/Header';
import { Button } from '@/ui/Button';
import {
  createRoom,
  createTable,
  deleteTable,
  getRooms,
  mergeTables,
  unmergeTable,
  updateTable,
  type Room,
  type Table,
} from '@/data';

type Mode = 'order' | 'manage';
type Theme = ReturnType<typeof useTheme>['theme'];

const GROUP_COLORS = ['#a855f7', '#ec4899', '#14b8a6', '#f97316', '#6366f1'];
function groupColor(groupId: string): string {
  let h = 0;
  for (let i = 0; i < groupId.length; i++) h = (h * 31 + groupId.charCodeAt(i)) >>> 0;
  return GROUP_COLORS[h % GROUP_COLORS.length]!;
}

function stateFill(state: string, theme: Theme): string {
  if (state === 'ATTENDED') return theme.warning;
  if (state === 'SERVED') return theme.success;
  return theme.surfaceAlt;
}

type Rect = { x: number; y: number; width: number; height: number };

/**
 * Push a moved table out of any tables it overlaps so they at most touch.
 * Resolves along the axis of smaller penetration; iterates for chains.
 */
function resolveOverlap(moved: Rect, others: Rect[]): { x: number; y: number } {
  let { x, y } = moved;
  const { width, height } = moved;
  for (let iter = 0; iter < 12; iter++) {
    let hit = false;
    for (const o of others) {
      const ox = Math.min(x + width, o.x + o.width) - Math.max(x, o.x);
      const oy = Math.min(y + height, o.y + o.height) - Math.max(y, o.y);
      if (ox > 0 && oy > 0) {
        hit = true;
        if (ox <= oy) x += x < o.x ? -ox : ox;
        else y += y < o.y ? -oy : oy;
      }
    }
    if (!hit) break;
  }
  return { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) };
}

export default function Canvas() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const router = useRouter();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('order');
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Zoom (applied to an inner layer; table drags divide by this so they track).
  const scale = useRef(new Animated.Value(1)).current;
  const scaleRef = useRef(1);
  const zoom = (factor: number) => {
    const next = Math.min(2.5, Math.max(0.5, scaleRef.current * factor));
    scaleRef.current = next;
    scale.setValue(next);
  };
  const resetView = () => {
    scaleRef.current = 1;
    scale.setValue(1);
    panOffset.setValue({ x: 0, y: 0 });
  };

  // Pan the floor plan. This responder lives on a dedicated background layer
  // BEHIND the tables (rendered with pointerEvents="box-none"), so it only ever
  // receives empty-space touches — it can never steal a touch on a table.
  const panOffset = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const canvasPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => panOffset.extractOffset(),
      onPanResponderMove: Animated.event([null, { dx: panOffset.x, dy: panOffset.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: () => panOffset.flattenOffset(),
    }),
  ).current;

  const load = useCallback(async () => {
    if (!token) return;
    const r = await getRooms(token);
    setRooms(r);
    setActiveRoomId((prev) => prev ?? r[0]?.id ?? null);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const room = rooms.find((r) => r.id === activeRoomId) ?? null;

  // All tables in a merge group reflect the group's (primary table's) state.
  const stateOf = (t: Table): string => {
    if (!t.mergeGroupId) return t.state;
    const primary = room?.tables.find((x) => x.id === t.mergeGroupId);
    return primary?.state ?? t.state;
  };

  const persistMove = async (id: string, x: number, y: number) => {
    if (!token) return;
    const current = room?.tables.find((t) => t.id === id);
    const others = (room?.tables ?? []).filter((t) => t.id !== id);
    const moved = {
      x,
      y,
      width: current?.width ?? 80,
      height: current?.height ?? 80,
    };
    // Tables may at most touch — never overlap.
    const resolved = resolveOverlap(moved, others);
    setRooms((prev) =>
      prev.map((r) => ({
        ...r,
        tables: r.tables.map((t) => (t.id === id ? { ...t, x: resolved.x, y: resolved.y } : t)),
      })),
    );
    try {
      await updateTable(token, id, { x: resolved.x, y: resolved.y });
    } catch {
      /* keep optimistic position */
    }
  };

  const onTapTable = (t: Table) => {
    if (mode === 'manage') {
      setSelected((prev) => (prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]));
    } else {
      router.push({ pathname: '/order', params: { tableId: t.id, label: t.label } });
    }
  };

  const fastOrder = () => router.push('/order');

  // Resize selected tables (backoffice-style management).
  const resizeSelected = async (delta: number) => {
    if (!token) return;
    const targets = (room?.tables ?? []).filter((t) => selected.includes(t.id));
    for (const tb of targets) {
      const width = Math.min(240, Math.max(48, tb.width + delta));
      const height = Math.min(240, Math.max(48, tb.height + delta));
      setRooms((prev) =>
        prev.map((r) => ({ ...r, tables: r.tables.map((t) => (t.id === tb.id ? { ...t, width, height } : t)) })),
      );
      try {
        await updateTable(token, tb.id, { width, height });
      } catch {
        /* keep optimistic size */
      }
    }
  };

  const addTable = async () => {
    if (!token || !activeRoomId) return;
    const n = (room?.tables.length ?? 0) + 1;
    await createTable(token, { roomId: activeRoomId, label: `Mesa ${n}`, x: 30, y: 30 });
    await load();
  };

  const addRoom = () => {
    Alert.prompt?.('Nova sala', 'Nome da sala', async (name) => {
      if (!token || !name?.trim()) return;
      const created = await createRoom(token, name.trim());
      await load();
      setActiveRoomId(created.id);
    });
  };

  const doMerge = async () => {
    if (!token || selected.length < 2) return;
    await mergeTables(token, selected);
    setSelected([]);
    await load();
  };

  const doUnmerge = async () => {
    if (!token || selected.length === 0) return;
    for (const id of selected) await unmergeTable(token, id);
    setSelected([]);
    await load();
  };

  const doDelete = async () => {
    if (!token || selected.length === 0) return;
    Alert.alert('Eliminar mesas', `Eliminar ${selected.length} mesa(s)?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          for (const id of selected) {
            try {
              await deleteTable(token, id);
            } catch (e: any) {
              Alert.alert('Erro', e?.message ?? 'Falha');
            }
          }
          setSelected([]);
          await load();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Mapa de mesas" />
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Mapa de mesas" />

      {/* Room tabs — wrap so they never overflow */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          padding: 12,
          backgroundColor: theme.surface,
          borderBottomWidth: 1,
          borderBottomColor: theme.border,
        }}
      >
        {rooms.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => setActiveRoomId(r.id)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: r.id === activeRoomId ? theme.primary : theme.surfaceAlt,
            }}
          >
            <Text style={{ color: r.id === activeRoomId ? theme.primaryText : theme.text, fontWeight: '600' }}>
              {r.name}
            </Text>
          </Pressable>
        ))}
        <Pressable onPress={addRoom} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.surfaceAlt }}>
          <Text style={{ color: theme.textMuted, fontWeight: '700' }}>＋ sala</Text>
        </Pressable>
      </View>

      {/* Canvas — empty space pans (background layer), tables move (own responder). */}
      <View style={{ flex: 1, overflow: 'hidden' }}>
        {/* Background only catches touches that miss every table. */}
        <View style={StyleSheet.absoluteFill} {...canvasPan.panHandlers} />
        <Animated.View
          pointerEvents="box-none"
          style={{ flex: 1, transform: panOffset.getTranslateTransform() }}
        >
          <Animated.View pointerEvents="box-none" style={{ flex: 1, transform: [{ scale }] }}>
            {room?.tables.map((t) => (
              <TableNode
                key={t.id}
                table={t}
                fillState={stateOf(t)}
                theme={theme}
                selected={selected.includes(t.id)}
                manage={mode === 'manage'}
                scaleRef={scaleRef}
                onTap={() => onTapTable(t)}
                onMove={(x, y) => persistMove(t.id, x, y)}
              />
            ))}
          </Animated.View>
        </Animated.View>

        {/* Zoom controls */}
        <View style={{ position: 'absolute', right: 12, bottom: 12, gap: 8 }}>
          <ZoomBtn theme={theme} label="＋" onPress={() => zoom(1.25)} />
          <ZoomBtn theme={theme} label="－" onPress={() => zoom(0.8)} />
          <ZoomBtn theme={theme} label="⤢" onPress={resetView} />
        </View>

        {room && room.tables.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>
            Sem mesas. Adicione uma abaixo.
          </Text>
        ) : null}
      </View>

      {/* Bottom bar */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          padding: 12,
          backgroundColor: theme.surface,
          borderTopWidth: 1,
          borderTopColor: theme.border,
        }}
      >
        {mode === 'order' ? (
          <>
            <Button label="⚡ Pedido rápido" onPress={fastOrder} />
            <Button label="Histórico" variant="secondary" onPress={() => router.push('/history')} />
            <Button label="Gerir mesas" variant="secondary" onPress={() => setMode('manage')} />
          </>
        ) : (
          <>
            <Button label={`Unir (${selected.length})`} disabled={selected.length < 2} onPress={doMerge} />
            <Button label="Separar" variant="secondary" disabled={selected.length === 0} onPress={doUnmerge} />
            <Button label="－ tam." variant="secondary" size="sm" disabled={selected.length === 0} onPress={() => resizeSelected(-16)} />
            <Button label="＋ tam." variant="secondary" size="sm" disabled={selected.length === 0} onPress={() => resizeSelected(16)} />
            <Button label="Eliminar" variant="danger" disabled={selected.length === 0} onPress={doDelete} />
            <Button label="＋ Mesa" variant="secondary" onPress={addTable} />
            <Button
              label="Concluir"
              variant="ghost"
              onPress={() => {
                setSelected([]);
                setMode('order');
              }}
            />
          </>
        )}
      </View>
    </View>
  );
}

function TableNode({
  table,
  fillState,
  theme,
  selected,
  manage,
  scaleRef,
  onTap,
  onMove,
}: {
  table: Table;
  fillState: string;
  theme: Theme;
  selected: boolean;
  manage: boolean;
  scaleRef: React.MutableRefObject<number>;
  onTap: () => void;
  onMove: (x: number, y: number) => void;
}) {
  const pan = useRef(new Animated.ValueXY({ x: table.x, y: table.y })).current;
  const base = useRef({ x: table.x, y: table.y }); // resting model position
  const lastModel = useRef({ x: table.x, y: table.y });
  // Latest handlers so the (memoized) PanResponder never goes stale.
  const handlers = useRef({ onTap, onMove });
  handlers.current = { onTap, onMove };

  // Re-sync when the position changes from outside (reload / collision fix).
  useEffect(() => {
    pan.setValue({ x: table.x, y: table.y });
    base.current = { x: table.x, y: table.y };
    lastModel.current = { x: table.x, y: table.y };
  }, [pan, table.x, table.y]);

  const responder = useRef(
    PanResponder.create({
      // Touches that start on a table are claimed here, so dragging a table
      // always moves it (the canvas only pans on empty space).
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2,
      onPanResponderGrant: () => {
        base.current = { ...lastModel.current };
      },
      onPanResponderMove: (_e, g) => {
        const s = scaleRef.current || 1;
        const x = base.current.x + g.dx / s; // divide by zoom so it tracks the finger
        const y = base.current.y + g.dy / s;
        lastModel.current = { x, y };
        pan.setValue({ x, y });
      },
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) < 5 && Math.abs(g.dy) < 5) {
          handlers.current.onTap();
          return;
        }
        const x = Math.max(0, Math.round(lastModel.current.x));
        const y = Math.max(0, Math.round(lastModel.current.y));
        pan.setValue({ x, y });
        handlers.current.onMove(x, y);
      },
    }),
  ).current;

  const grouped = !!table.mergeGroupId;
  const borderColor = selected
    ? theme.primary
    : grouped
      ? groupColor(table.mergeGroupId!)
      : theme.border;

  return (
    <Animated.View
      {...responder.panHandlers}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: table.width,
        height: table.height,
        transform: pan.getTranslateTransform(),
        backgroundColor: stateFill(fillState, theme),
        borderRadius: 12,
        borderWidth: selected || grouped ? 3 : 1,
        borderColor,
        alignItems: 'center',
        justifyContent: 'center',
        ...(manage ? { borderStyle: 'dashed' as const } : {}),
      }}
    >
      <Text style={{ color: theme.text, fontWeight: '800' }}>{table.label}</Text>
      <Text style={{ color: theme.textMuted, fontSize: 10 }}>{table.seats} lug.</Text>
      {grouped ? <Text style={{ position: 'absolute', top: 2, right: 6, color: borderColor, fontSize: 12 }}>⛓</Text> : null}
    </Animated.View>
  );
}

function ZoomBtn({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: theme.surface,
        borderWidth: 1,
        borderColor: theme.border,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
      }}
    >
      <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
