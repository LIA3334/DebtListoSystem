const amount = i => Number(i.balance_cents || 0);
// Group by ID, not name; include active released agreements, never requested/approved ones.
export function activeCustomers(customers, debts, installments) {
    const active = new Map();
    for (const debt of debts) if (debt.status === 'active') {
        const cid = String(debt.customer_id);
        if (!active.has(cid)) active.set(cid, new Set());
        active.get(cid).add(String(debt.id));
    }
    const byCustomer = new Map();
    for (const i of installments) {
        const cid = String(i.customer_id);
        if (!active.get(cid)?.has(String(i.debt_id))) continue;
        if (!byCustomer.has(cid)) byCustomer.set(cid, []);
        byCustomer.get(cid).push(i);
    }
    return customers.filter(c => active.has(String(c.id))).map(c => {
        const list = byCustomer.get(String(c.id)) || [];
        const unpaid = list.filter(i => amount(i) > 0).sort((a,b) => a.due_date.localeCompare(b.due_date) || Number(a.id)-Number(b.id));
        return { ...c, plan_count: active.get(String(c.id)).size, unpaid_count: unpaid.length, overdue_count: unpaid.filter(i => i.status === 'Overdue').length, balance_cents: unpaid.reduce((sum,i)=>sum+amount(i),0), next_due: unpaid[0]?.due_date || null };
    });
}
export function customerSchedules(customerId, debts, installments) {
    const owned = debts.filter(d => String(d.customer_id) === String(customerId) && ['active','completed'].includes(d.status));
    return owned.sort((a,b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || Number(b.id)-Number(a.id)).map(d => ({...d, schedule: installments.filter(i => String(i.customer_id) === String(customerId) && String(i.debt_id) === String(d.id)).sort((a,b)=>Number(a.number)-Number(b.number))}));
}
