import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import {
  createAdminUser,
  getAdminUsers,
  getRoles,
  updateAdminUser,
  type AdminUser,
  type Role,
} from '@/data';

export default function AdminUsersScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AdminUser | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState<string | null>(null);
  const [hiring, setHiring] = useState({ legalName: '', dateOfBirth: '', nif: '', phone: '', address: '', hiringNotes: '' });
  const [busy, setBusy] = useState(false);
  const setH = (k: keyof typeof hiring, v: string) => setHiring((h) => ({ ...h, [k]: v }));

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [u, r] = await Promise.all([getAdminUsers(token), getRoles(token)]);
      setUsers(u);
      setRoles(r);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!token || !name || !email || password.length < 6) {
      Alert.alert('Dados em falta', 'Nome, email e palavra-passe (mín. 6)');
      return;
    }
    setBusy(true);
    try {
      await createAdminUser(token, {
        name,
        email,
        password,
        roleId: roleId ?? undefined,
        legalName: hiring.legalName || undefined,
        dateOfBirth: hiring.dateOfBirth || undefined,
        nif: hiring.nif || undefined,
        phone: hiring.phone || undefined,
        address: hiring.address || undefined,
        hiringNotes: hiring.hiringNotes || undefined,
      });
      setName('');
      setEmail('');
      setPassword('');
      setRoleId(null);
      setHiring({ legalName: '', dateOfBirth: '', nif: '', phone: '', address: '', hiringNotes: '' });
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <UserEditor
        user={editing}
        roles={roles}
        theme={theme}
        token={token!}
        onDone={async () => {
          setEditing(null);
          await load();
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
          <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
            {users.map((u) => (
              <Pressable
                key={u.id}
                onPress={() => setEditing(u)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 14,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{u.name}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {u.email} · {u.role ?? '—'} {u.active ? '' : '· inativo'}
                  </Text>
                </View>
                <Text style={{ color: theme.primary }}>Editar ›</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 14, gap: 10 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>
              Novo utilizador
            </Text>
            <Input theme={theme} placeholder="Nome" value={name} onChange={setName} />
            <Input theme={theme} placeholder="Email" value={email} onChange={setEmail} keyboard="email-address" />
            <Input theme={theme} placeholder="Palavra-passe" value={password} onChange={setPassword} secure />
            <RolePicker theme={theme} roles={roles} value={roleId} onChange={setRoleId} />
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>Dados de contratação (opcional)</Text>
            <Input theme={theme} placeholder="Nome legal completo" value={hiring.legalName} onChange={(v) => setH('legalName', v)} />
            <Input theme={theme} placeholder="Data de nascimento (AAAA-MM-DD)" value={hiring.dateOfBirth} onChange={(v) => setH('dateOfBirth', v)} />
            <Input theme={theme} placeholder="NIF" value={hiring.nif} onChange={(v) => setH('nif', v)} />
            <Input theme={theme} placeholder="Telefone" value={hiring.phone} onChange={(v) => setH('phone', v)} />
            <Input theme={theme} placeholder="Morada" value={hiring.address} onChange={(v) => setH('address', v)} />
            <Input theme={theme} placeholder="Notas" value={hiring.hiringNotes} onChange={(v) => setH('hiringNotes', v)} />
            <Button label="Criar utilizador" fullWidth loading={busy} onPress={create} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function UserEditor({
  user,
  roles,
  theme,
  token,
  onDone,
  onCancel,
}: {
  user: AdminUser;
  roles: Role[];
  theme: Theme;
  token: string;
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [roleId, setRoleId] = useState<string | null>(user.roleId);
  const [active, setActive] = useState(user.active);
  const [password, setPassword] = useState('');
  const [legalName, setLegalName] = useState(user.legalName ?? '');
  const [dob, setDob] = useState(user.dateOfBirth ?? '');
  const [nif, setNif] = useState(user.nif ?? '');
  const [phone, setPhone] = useState(user.phone ?? '');
  const [address, setAddress] = useState(user.address ?? '');
  const [notes, setNotes] = useState(user.hiringNotes ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateAdminUser(token, user.id, {
        name,
        email,
        roleId,
        active,
        legalName,
        dateOfBirth: dob,
        nif,
        phone,
        address,
        hiringNotes: notes,
        ...(password.length >= 6 ? { password } : {}),
      });
      await onDone();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>Editar utilizador</Text>
        <Label theme={theme}>Conta</Label>
        <Input theme={theme} placeholder="Nome" value={name} onChange={setName} />
        <Input theme={theme} placeholder="Email" value={email} onChange={setEmail} keyboard="email-address" />
        <RolePicker theme={theme} roles={roles} value={roleId} onChange={setRoleId} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text }}>Ativo</Text>
          <Switch value={active} onValueChange={setActive} />
        </View>
        <Input theme={theme} placeholder="Nova palavra-passe (opcional)" value={password} onChange={setPassword} secure />

        <Label theme={theme}>Dados de contratação</Label>
        <Input theme={theme} placeholder="Nome legal completo" value={legalName} onChange={setLegalName} />
        <Input theme={theme} placeholder="Data de nascimento (AAAA-MM-DD)" value={dob} onChange={setDob} />
        <Input theme={theme} placeholder="NIF" value={nif} onChange={setNif} />
        <Input theme={theme} placeholder="Telefone" value={phone} onChange={setPhone} />
        <Input theme={theme} placeholder="Morada" value={address} onChange={setAddress} />
        <Input theme={theme} placeholder="Notas" value={notes} onChange={setNotes} />

        <Button label="Guardar" fullWidth loading={saving} onPress={save} />
        <Button label="Cancelar" variant="ghost" fullWidth onPress={onCancel} />
      </ScrollView>
    </View>
  );
}

function Label({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return (
    <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginTop: 6 }}>
      {children}
    </Text>
  );
}

function RolePicker({
  theme,
  roles,
  value,
  onChange,
}: {
  theme: Theme;
  roles: Role[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      <Chip theme={theme} label="Sem função" active={!value} onPress={() => onChange(null)} />
      {roles.map((r) => (
        <Chip key={r.id} theme={theme} label={r.name} active={value === r.id} onPress={() => onChange(r.id)} />
      ))}
    </ScrollView>
  );
}

function Chip({
  theme,
  label,
  active,
  onPress,
}: {
  theme: Theme;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: active ? theme.primary : theme.surfaceAlt }}
    >
      <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Input({
  theme,
  placeholder,
  value,
  onChange,
  secure,
  keyboard,
}: {
  theme: Theme;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  secure?: boolean;
  keyboard?: 'default' | 'email-address';
}) {
  return (
    <TextInput
      placeholder={placeholder}
      placeholderTextColor={theme.textMuted}
      value={value}
      onChangeText={onChange}
      secureTextEntry={secure}
      autoCapitalize={keyboard === 'email-address' ? 'none' : 'sentences'}
      keyboardType={keyboard ?? 'default'}
      style={{ backgroundColor: theme.surfaceAlt, color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12 }}
    />
  );
}
