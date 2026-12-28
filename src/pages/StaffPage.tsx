import * as React from 'react';
import { Plus, UserCheck, UserX } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { useApp } from '@/context/AppContext';
import {
  createEmployeeWithLogin,
  listEmployees,
  listRoles,
  toggleEmployeeActive,
} from '@/db/repositories/staffAndReportsRepo';
import { formatMoney, toMinorUnits } from '@/lib/money';

export function StaffPage() {
  const { db, shop, session } = useApp();
  const [employees, setEmployees] = React.useState<Awaited<ReturnType<typeof listEmployees>>>([]);
  const [roles, setRoles] = React.useState<Awaited<ReturnType<typeof listRoles>>>([]);
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [fullName, setFullName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [roleId, setRoleId] = React.useState('');
  const [roleTitle, setRoleTitle] = React.useState('Cashier');
  const [salary, setSalary] = React.useState('0.00');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');

  const currency = shop?.currency ?? 'PKR';

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [e, r] = await Promise.all([listEmployees(db, shop.id), listRoles(db, shop.id)]);
    setEmployees(e);
    setRoles(r);
    if (!roleId && r[0]) setRoleId(r[0].id);
  }, [db, shop, roleId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    try {
      await createEmployeeWithLogin(db, {
        shopId: shop.id,
        fullName,
        phone,
        roleId,
        roleTitle,
        salaryMinor: toMinorUnits(salary || '0'),
        username: username.trim() || undefined,
        password: password || undefined,
        actorUserId: session?.userId,
      });
      setOpen(false);
      setFullName('');
      setPhone('');
      setUsername('');
      setPassword('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create staff member.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Staff</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Manage employees, roles, PBKDF2-hashed login accounts, and account status.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => { setError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />
          Add Staff Member
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">Username</th>
                <th className="px-4 py-2.5 font-medium text-right">Salary</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="px-4 py-2.5 font-medium">{emp.full_name}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{emp.role_title}</td>
                  <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">{emp.username ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right">{formatMoney(Number(emp.salary_minor), currency)}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant={emp.is_active ? 'success' : 'danger'}>
                      {emp.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (!db || !shop) return;
                        await toggleEmployeeActive(db, shop.id, emp.id, emp.is_active !== 1, session?.userId);
                        await load();
                      }}
                    >
                      {emp.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                      {emp.is_active ? 'Disable' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} title="Add Staff Member">
        <form onSubmit={handleSave} className="space-y-3">
          {error && <div className="text-xs text-[var(--danger)]">{error}</div>}
          <Input label="Full Name *" value={fullName} onChange={(e) => setFullName(e.target.value)} required autoFocus />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Job Title *" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} required />
            <div className="space-y-1">
              <label className="text-xs font-medium">Permission Role</label>
              <select value={roleId} onChange={(e) => setRoleId(e.target.value)} className="clay-inset h-9 w-full rounded-xl px-3 text-sm">
                {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
            <Input label={`Monthly Salary (${currency})`} value={salary} onChange={(e) => setSalary(e.target.value)} />
            <Input label="Login Username (optional)" value={username} onChange={(e) => setUsername(e.target.value)} />
            <Input label="Login Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Staff</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
