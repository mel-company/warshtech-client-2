"use client";

import * as React from "react";
import { BookOpen, Loader2, Scale } from "lucide-react";
import { toast } from "sonner";

import { useTranslation } from "@/lib/i18n";
import apiClient from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Account = {
  id: string;
  code: string;
  nameAr: string;
  type: string;
  branchName: string | null;
  isPostable: boolean;
  isActive: boolean;
};

type Journal = {
  id: string;
  entryNumber: string;
  entryDate: string;
  status: "DRAFT" | "POSTED" | "REVERSED";
  memo: string | null;
  sourceType: string;
  debitTotal: number;
  creditTotal: number;
  balanced: boolean;
  lines: Array<{
    id: string;
    debit: number;
    credit: number;
    account: { code: string; nameAr: string };
  }>;
};

type TrialBalance = {
  rows: Array<{
    accountId: string;
    code: string;
    nameAr: string;
    balanceDebit: number;
    balanceCredit: number;
  }>;
  debitTotal: number;
  creditTotal: number;
  balanced: boolean;
};

type Readiness = {
  chartReady: boolean;
  periodsReady: boolean;
  postedJournals: number;
  openingBalancesLocked: boolean;
  negativeStock: Array<{ id: string; name: string; stock: number }>;
  blockers: string[];
};

type Period = {
  id: string;
  year: number;
  month: number;
  status: "OPEN" | "CLOSED";
};

type ProfitLoss = {
  revenue: number;
  expenses: number;
  netProfit: number;
  operationalRevenue: number;
  operationalCost: number;
  operationalProfit: number;
  estimatedCost: number;
  weightedAverageCost: number;
  estimatedLines: number;
  profitIsFinal: boolean;
  warnings: string[];
};

type Ledger = {
  account: { code: string; nameAr: string };
  balance: number;
  movements: Array<{
    id: string;
    date: string;
    entryNumber: string;
    debit: number;
    credit: number;
    balance: number;
    memo: string | null;
  }>;
};

const TABS = [
  "readiness",
  "accounts",
  "journals",
  "trialBalance",
  "profitLoss",
  "ledger",
  "periods",
] as const;

function money(value: number) {
  return value.toLocaleString("en-US");
}

export function AccountingPage() {
  const { t } = useTranslation();
  const a = t.accounting;
  const [tab, setTab] = React.useState<(typeof TABS)[number]>("readiness");
  const [loading, setLoading] = React.useState(true);
  const [accounts, setAccounts] = React.useState<Account[]>([]);
  const [journals, setJournals] = React.useState<Journal[]>([]);
  const [trial, setTrial] = React.useState<TrialBalance | null>(null);
  const [readiness, setReadiness] = React.useState<Readiness | null>(null);
  const [periods, setPeriods] = React.useState<Period[]>([]);
  const [ledger, setLedger] = React.useState<Ledger | null>(null);
  const [profit, setProfit] = React.useState<ProfitLoss | null>(null);
  const [accountId, setAccountId] = React.useState("");
  const [memo, setMemo] = React.useState("");
  const [debitAccount, setDebitAccount] = React.useState("");
  const [creditAccount, setCreditAccount] = React.useState("");
  const [amount, setAmount] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [acc, jour, tb, ready, per] = await Promise.all([
        apiClient.get<Account[]>("/accounting/accounts"),
        apiClient.get<{ data: Journal[] }>("/accounting/journals"),
        apiClient.get<TrialBalance>("/accounting/trial-balance"),
        apiClient.get<Readiness>("/accounting/readiness"),
        apiClient.get<Period[]>("/accounting/periods"),
      ]);
      setAccounts(acc);
      setJournals(jour.data);
      setTrial(tb);
      setReadiness(ready);
      setPeriods(per);
      try {
        setProfit(await apiClient.get<ProfitLoss>("/accounting/profit-loss"));
      } catch {
        setProfit(null);
      }
      const postable = acc.filter((row) => row.isPostable);
      if (!debitAccount && postable[0]) setDebitAccount(postable[0].id);
      if (!creditAccount && postable[1]) setCreditAccount(postable[1].id);
    } catch {
      toast.error(a.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [a.loadFailed]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const postableAccounts = accounts.filter((row) => row.isPostable && row.isActive);

  async function setupBooks() {
    await apiClient.post("/accounting/setup", {});
    toast.success(a.setupDone);
    await load();
  }

  async function createAndPost() {
    const value = Number(amount);
    if (!debitAccount || !creditAccount || !value) return;
    const created = await apiClient.post<Journal>("/accounting/journals", {
      entryDate: new Date().toISOString(),
      memo,
      lines: [
        { accountId: debitAccount, debit: value },
        { accountId: creditAccount, credit: value },
      ],
    });
    await apiClient.post(`/accounting/journals/${created.id}/post`, {});
    setMemo("");
    setAmount("");
    await load();
  }

  async function reverseJournal(id: string) {
    await apiClient.post(`/accounting/journals/${id}/reverse`, {});
    await load();
  }

  async function openLedger(id: string) {
    setAccountId(id);
    const data = await apiClient.get<Ledger>(`/accounting/ledger/${id}`);
    setLedger(data);
    setTab("ledger");
  }

  async function closePeriod(id: string) {
    try {
      await apiClient.post(`/accounting/periods/${id}/close`, {});
      await load();
    } catch {
      toast.error(a.closeBlocked);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <BookOpen className="size-6" />
            {a.title}
          </h1>
          <p className="text-sm text-muted-foreground">{a.subtitle}</p>
        </div>
        <Button onClick={() => void setupBooks()}>{a.setup}</Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((id) => (
          <Button
            key={id}
            variant={tab === id ? "default" : "outline"}
            size="sm"
            onClick={() => setTab(id)}
          >
            {a[id]}
          </Button>
        ))}
      </div>

      {tab === "readiness" && readiness && (
        <Card>
          <CardHeader>
            <CardTitle>{a.readiness}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{a.ledgerSource}</p>
            <p>{a.openingBlocked}</p>
            <p>{a.cashCountRequired}</p>
            <p>{a.estimatedCosts}</p>
            <p>
              {a.journals}: {readiness.postedJournals}
            </p>
            <div>
              <p className="font-medium">{a.negativeStock}</p>
              {readiness.negativeStock.length === 0 ? (
                <p className="text-muted-foreground">{a.noNegativeStock}</p>
              ) : (
                <ul className="list-disc pr-5">
                  {readiness.negativeStock.map((row) => (
                    <li key={row.id}>
                      {row.name}: {row.stock}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <ul className="list-disc pr-5 text-muted-foreground">
              {readiness.blockers.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {tab === "accounts" && (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{a.code}</TableHead>
                  <TableHead>{a.account}</TableHead>
                  <TableHead>{a.type}</TableHead>
                  <TableHead>{a.branch}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => row.isPostable && void openLedger(row.id)}
                  >
                    <TableCell>{row.code}</TableCell>
                    <TableCell>{row.nameAr}</TableCell>
                    <TableCell>{row.type}</TableCell>
                    <TableCell>{row.branchName ?? a.workshopTotal}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "journals" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{a.newJournal}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div>
                <Label>{a.memo}</Label>
                <Input value={memo} onChange={(e) => setMemo(e.target.value)} />
              </div>
              <div>
                <Label>{a.debit}</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value={debitAccount}
                  onChange={(e) => setDebitAccount(e.target.value)}
                >
                  {postableAccounts.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.code} — {row.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>{a.credit}</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value={creditAccount}
                  onChange={(e) => setCreditAccount(e.target.value)}
                >
                  {postableAccounts.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.code} — {row.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>{a.balance}</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <Button onClick={() => void createAndPost()}>{a.post}</Button>
            </CardContent>
          </Card>

          {journals.length === 0 ? (
            <p className="text-sm text-muted-foreground">{a.emptyJournals}</p>
          ) : (
            journals.map((journal) => (
              <Card key={journal.id}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">
                    {journal.entryNumber} — {journal.memo || journal.sourceType}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge>{journal.status}</Badge>
                    {journal.status === "POSTED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void reverseJournal(journal.id)}
                      >
                        {a.reverse}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{a.account}</TableHead>
                        <TableHead>{a.debit}</TableHead>
                        <TableHead>{a.credit}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {journal.lines.map((line) => (
                        <TableRow key={line.id}>
                          <TableCell>
                            {line.account.code} — {line.account.nameAr}
                          </TableCell>
                          <TableCell>{money(line.debit)}</TableCell>
                          <TableCell>{money(line.credit)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "trialBalance" && trial && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="size-4" />
              {a.trialBalance}
            </CardTitle>
            <p className="text-sm text-muted-foreground">{a.ledgerSource}</p>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{a.code}</TableHead>
                  <TableHead>{a.account}</TableHead>
                  <TableHead>{a.debit}</TableHead>
                  <TableHead>{a.credit}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trial.rows.map((row) => (
                  <TableRow key={row.accountId}>
                    <TableCell>{row.code}</TableCell>
                    <TableCell>{row.nameAr}</TableCell>
                    <TableCell>{money(row.balanceDebit)}</TableCell>
                    <TableCell>{money(row.balanceCredit)}</TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell colSpan={2}>
                    {trial.balanced ? a.balanced : a.unbalanced}
                  </TableCell>
                  <TableCell>{money(trial.debitTotal)}</TableCell>
                  <TableCell>{money(trial.creditTotal)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "profitLoss" && profit && (
        <Card>
          <CardHeader>
            <CardTitle>{a.profitLoss}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {profit.profitIsFinal ? a.profitFinal : a.profitNotFinal}
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>
              {a.ledgerProfit}: {money(profit.netProfit)}
            </p>
            <p>
              {a.operationalProfit}: {money(profit.operationalProfit)}
            </p>
            <p>
              {a.estimatedCost}: {money(profit.estimatedCost)}
            </p>
            <p>
              {a.recordedCost}: {money(profit.weightedAverageCost)}
            </p>
            <ul className="list-disc pr-5 text-muted-foreground">
              {profit.warnings.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {tab === "ledger" && (
        <Card>
          <CardHeader>
            <CardTitle>{a.ledger}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={accountId}
              onChange={(e) => void openLedger(e.target.value)}
            >
              <option value="">{a.selectAccount}</option>
              {postableAccounts.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code} — {row.nameAr}
                </option>
              ))}
            </select>
            {ledger && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{a.date}</TableHead>
                    <TableHead>{a.journals}</TableHead>
                    <TableHead>{a.debit}</TableHead>
                    <TableHead>{a.credit}</TableHead>
                    <TableHead>{a.balance}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledger.movements.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        {new Date(row.date).toLocaleDateString("en-GB")}
                      </TableCell>
                      <TableCell>{row.entryNumber}</TableCell>
                      <TableCell>{money(row.debit)}</TableCell>
                      <TableCell>{money(row.credit)}</TableCell>
                      <TableCell>{money(row.balance)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "periods" && (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{a.periods}</TableHead>
                  <TableHead>{a.status}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.map((period) => (
                  <TableRow key={period.id}>
                    <TableCell>
                      {period.year}-{String(period.month).padStart(2, "0")}
                    </TableCell>
                    <TableCell>
                      {period.status === "OPEN" ? a.open : a.closed}
                    </TableCell>
                    <TableCell>
                      {period.status === "OPEN" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void closePeriod(period.id)}
                        >
                          {a.closePeriod}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
