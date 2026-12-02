export function isWalletBalanceReconciled(balance: number, ledgerBalance: number) {
  return Number.isSafeInteger(balance) &&
    Number.isSafeInteger(ledgerBalance) &&
    balance >= 0 &&
    balance === ledgerBalance;
}
