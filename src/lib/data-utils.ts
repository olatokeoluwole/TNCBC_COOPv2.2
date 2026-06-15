export function simulateAggregation(transactions: any[], options?: { dateRange?: string, emailQuery?: string }) {
  // transactions should be the array from db
  const usersMap = new Map();

  for (const t of transactions) {
    const userId = t.user_id;
    if (!usersMap.has(userId)) {
      usersMap.set(userId, {
        user_id: userId,
        email: t.profiles?.email || 'unknown@example.com',
        full_name: t.profiles?.full_name || 'Admin or Deleted',
        shares_dr: 0, shares_cr: 0,
        savings_dr: 0, savings_cr: 0,
        loans_dr: 0, loans_cr: 0,
        special_savings_dr: 0, special_savings_cr: 0,
        latest_date: new Date(t.created_at).getTime()
      });
    }

    const u = usersMap.get(userId);
    u.shares_dr += Number(t.shares_dr || 0);
    u.shares_cr += Number(t.shares_cr || 0);
    u.savings_dr += Number(t.savings_dr || 0);
    u.savings_cr += Number(t.savings_cr || 0);
    u.loans_dr += Number(t.loans_dr || 0);
    u.loans_cr += Number(t.loans_cr || 0);
    u.special_savings_dr += Number(t.special_savings_dr || 0);
    u.special_savings_cr += Number(t.special_savings_cr || 0);
    
    const tTime = new Date(t.created_at).getTime();
    if (tTime > u.latest_date) u.latest_date = tTime;
  }

  const results = Array.from(usersMap.values());
  results.sort((a, b) => b.latest_date - a.latest_date);
  
  if (options?.emailQuery) {
     return results.filter(r => r.email.toLowerCase().includes(options.emailQuery!.toLowerCase()));
  }

  // The caller handles date filtering before passing transactions
  return results;
}
