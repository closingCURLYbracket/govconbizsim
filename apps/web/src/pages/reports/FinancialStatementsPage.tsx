import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";

interface BusinessUnit {
  unit_id: string;
  name: string;
}

interface Period {
  period_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

interface ChartOfAccount {
  account_id: string;
  account_number: string;
  name: string;
  type: string;
  subtype: string | null;
  is_allowable: boolean;
  normal_balance: string;
  is_active: boolean;
}

interface CashFlowForecast {
  forecast_id: string;
  beginning_cash: number;
  projected_inflows: number;
  projected_outflows: number;
  net_cash_flow: number;
  ending_cash: number;
}

type TabType = "income" | "balance" | "cashflow";

function usd(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
}

export default function FinancialStatementsPage() {
  const [activeTab, setActiveTab] = useState<TabType>("income");
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [cashFlowData, setCashFlowData] = useState<CashFlowForecast | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBusinessUnits();
    fetchPeriods();
  }, []);

  useEffect(() => {
    if (selectedUnitId) {
      fetchAccounts();
    }
  }, [selectedUnitId]);

  useEffect(() => {
    if (selectedUnitId && selectedPeriodId && activeTab === "cashflow") {
      fetchCashFlowForecast();
    }
  }, [selectedUnitId, selectedPeriodId, activeTab]);

  async function fetchBusinessUnits() {
    const { data, error } = await supabase
      .from("business_unit")
      .select("unit_id, name")
      .order("name");

    if (!error && data) {
      setBusinessUnits(data);
      if (data.length > 0) {
        setSelectedUnitId(data[0].unit_id);
      }
    }
  }

  async function fetchPeriods() {
    const { data, error } = await supabase
      .from("period")
      .select("period_id, name, start_date, end_date")
      .order("start_date", { ascending: false });

    if (!error && data) {
      setPeriods(data);
      if (data.length > 0) {
        setSelectedPeriodId(data[0].period_id);
      }
    }
  }

  async function fetchAccounts() {
    setLoading(true);
    const { data, error } = await supabase
      .from("chart_of_accounts")
      .select("*")
      .eq("unit_id", selectedUnitId)
      .eq("is_active", true)
      .order("account_number");

    if (!error && data) {
      setAccounts(data);
    }
    setLoading(false);
  }

  async function fetchCashFlowForecast() {
    const { data, error } = await supabase
      .from("cash_flow_forecast")
      .select("*")
      .eq("unit_id", selectedUnitId)
      .eq("period_id", selectedPeriodId)
      .single();

    if (!error && data) {
      setCashFlowData(data);
    } else {
      setCashFlowData(null);
    }
  }

  function getAccountsByRange(startRange: number, endRange: number): ChartOfAccount[] {
    return accounts.filter(
      (acc) =>
        parseInt(acc.account_number) >= startRange &&
        parseInt(acc.account_number) < endRange
    );
  }

  function renderIncomeStatement() {
    const revenueAccounts = getAccountsByRange(4000, 5000);
    const directCostAccounts = getAccountsByRange(5000, 6000);
    const fringeAccounts = getAccountsByRange(6000, 7000);
    const overheadAccounts = getAccountsByRange(7000, 8000);
    const gaAccounts = getAccountsByRange(8000, 9000);
    const unallowableAccounts = getAccountsByRange(9000, 10000);

    const totalRevenue = 0; // Placeholder
    const totalDirectCosts = 0;
    const grossMargin = totalRevenue - totalDirectCosts;
    const totalFringe = 0;
    const totalOverhead = 0;
    const totalGA = 0;
    const totalIndirect = totalFringe + totalOverhead + totalGA;
    const operatingIncome = grossMargin - totalIndirect;
    const totalUnallowable = 0;
    const netIncome = operatingIncome - totalUnallowable;

    return (
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-8">
        <h2 className="text-2xl font-bold text-white mb-6">Income Statement</h2>

        <table className="w-full text-sm">
          <tbody>
            {/* Revenue Section */}
            <tr>
              <td className="py-2 font-bold text-white">Revenue</td>
              <td className="py-2 text-right"></td>
            </tr>
            {revenueAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Revenue</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalRevenue)}</td>
            </tr>

            {/* Direct Costs Section */}
            <tr>
              <td className="py-2 pt-4 font-bold text-white">Direct Costs</td>
              <td className="py-2 pt-4 text-right"></td>
            </tr>
            {directCostAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Direct Costs</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalDirectCosts)}</td>
            </tr>

            {/* Gross Margin */}
            <tr className="border-t-2 border-gray-600">
              <td className="py-2 font-bold text-teal-400">Gross Margin</td>
              <td className="py-2 text-right font-bold text-teal-400">{usd(grossMargin)}</td>
            </tr>

            {/* Fringe Benefits */}
            <tr>
              <td className="py-2 pt-4 font-bold text-white">Fringe Benefits</td>
              <td className="py-2 pt-4 text-right"></td>
            </tr>
            {fringeAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Fringe</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalFringe)}</td>
            </tr>

            {/* Overhead */}
            <tr>
              <td className="py-2 pt-4 font-bold text-white">Overhead</td>
              <td className="py-2 pt-4 text-right"></td>
            </tr>
            {overheadAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Overhead</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalOverhead)}</td>
            </tr>

            {/* G&A */}
            <tr>
              <td className="py-2 pt-4 font-bold text-white">General & Administrative</td>
              <td className="py-2 pt-4 text-right"></td>
            </tr>
            {gaAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total G&A</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalGA)}</td>
            </tr>

            {/* Total Indirect */}
            <tr className="border-t-2 border-gray-600">
              <td className="py-2 font-semibold text-white">Total Indirect Costs</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalIndirect)}</td>
            </tr>

            {/* Operating Income */}
            <tr className="border-t-2 border-gray-600">
              <td className="py-2 font-bold text-teal-400">Operating Income</td>
              <td className="py-2 text-right font-bold text-teal-400">{usd(operatingIncome)}</td>
            </tr>

            {/* Unallowable Costs */}
            <tr>
              <td className="py-2 pt-4 font-bold text-white">Unallowable Costs</td>
              <td className="py-2 pt-4 text-right"></td>
            </tr>
            {unallowableAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Unallowable</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalUnallowable)}</td>
            </tr>

            {/* Net Income */}
            <tr className="border-t-4 border-gray-600">
              <td className="py-3 font-bold text-xl text-teal-400">Net Income</td>
              <td className="py-3 text-right font-bold text-xl text-teal-400">{usd(netIncome)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  function renderBalanceSheet() {
    const assetAccounts = getAccountsByRange(1000, 2000);
    const liabilityAccounts = getAccountsByRange(2000, 3000);
    const equityAccounts = getAccountsByRange(3000, 4000);

    const currentAssets = assetAccounts.filter((acc) =>
      acc.subtype?.toLowerCase().includes("current") || parseInt(acc.account_number) < 1500
    );
    const fixedAssets = assetAccounts.filter((acc) =>
      !acc.subtype?.toLowerCase().includes("current") && parseInt(acc.account_number) >= 1500
    );

    const totalCurrentAssets = 0;
    const totalFixedAssets = 0;
    const totalAssets = totalCurrentAssets + totalFixedAssets;

    const currentLiabilities = liabilityAccounts.filter((acc) =>
      acc.subtype?.toLowerCase().includes("current") || parseInt(acc.account_number) < 2500
    );
    const longTermLiabilities = liabilityAccounts.filter((acc) =>
      !acc.subtype?.toLowerCase().includes("current") && parseInt(acc.account_number) >= 2500
    );

    const totalCurrentLiabilities = 0;
    const totalLongTermLiabilities = 0;
    const totalLiabilities = totalCurrentLiabilities + totalLongTermLiabilities;
    const totalEquity = 0;
    const totalLiabilitiesEquity = totalLiabilities + totalEquity;

    return (
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-8">
        <h2 className="text-2xl font-bold text-white mb-6">Balance Sheet</h2>

        <table className="w-full text-sm">
          <tbody>
            {/* Assets Section */}
            <tr>
              <td className="py-2 font-bold text-xl text-white">ASSETS</td>
              <td className="py-2 text-right"></td>
            </tr>

            {/* Current Assets */}
            <tr>
              <td className="py-2 pt-3 font-bold text-white">Current Assets</td>
              <td className="py-2 pt-3 text-right"></td>
            </tr>
            {currentAssets.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Current Assets</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalCurrentAssets)}</td>
            </tr>

            {/* Fixed Assets */}
            <tr>
              <td className="py-2 pt-3 font-bold text-white">Fixed Assets</td>
              <td className="py-2 pt-3 text-right"></td>
            </tr>
            {fixedAssets.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Fixed Assets</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalFixedAssets)}</td>
            </tr>

            {/* Total Assets */}
            <tr className="border-t-4 border-gray-600">
              <td className="py-3 font-bold text-lg text-teal-400">TOTAL ASSETS</td>
              <td className="py-3 text-right font-bold text-lg text-teal-400">{usd(totalAssets)}</td>
            </tr>

            {/* Spacer */}
            <tr>
              <td className="py-3" colSpan={2}></td>
            </tr>

            {/* Liabilities & Equity Section */}
            <tr>
              <td className="py-2 font-bold text-xl text-white">LIABILITIES & EQUITY</td>
              <td className="py-2 text-right"></td>
            </tr>

            {/* Current Liabilities */}
            <tr>
              <td className="py-2 pt-3 font-bold text-white">Current Liabilities</td>
              <td className="py-2 pt-3 text-right"></td>
            </tr>
            {currentLiabilities.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Current Liabilities</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalCurrentLiabilities)}</td>
            </tr>

            {/* Long-term Liabilities */}
            {longTermLiabilities.length > 0 && (
              <>
                <tr>
                  <td className="py-2 pt-3 font-bold text-white">Long-term Liabilities</td>
                  <td className="py-2 pt-3 text-right"></td>
                </tr>
                {longTermLiabilities.map((acc) => (
                  <tr key={acc.account_id}>
                    <td className="py-1 pl-6 text-gray-300">
                      {acc.account_number} - {acc.name}
                    </td>
                    <td className="py-1 text-right text-gray-300">{usd(0)}</td>
                  </tr>
                ))}
                <tr className="border-t border-gray-700">
                  <td className="py-2 pl-6 font-semibold text-white">Total Long-term Liabilities</td>
                  <td className="py-2 text-right font-semibold text-white">{usd(totalLongTermLiabilities)}</td>
                </tr>
              </>
            )}

            {/* Total Liabilities */}
            <tr className="border-t-2 border-gray-600">
              <td className="py-2 font-bold text-white">Total Liabilities</td>
              <td className="py-2 text-right font-bold text-white">{usd(totalLiabilities)}</td>
            </tr>

            {/* Equity */}
            <tr>
              <td className="py-2 pt-3 font-bold text-white">Equity</td>
              <td className="py-2 pt-3 text-right"></td>
            </tr>
            {equityAccounts.map((acc) => (
              <tr key={acc.account_id}>
                <td className="py-1 pl-6 text-gray-300">
                  {acc.account_number} - {acc.name}
                </td>
                <td className="py-1 text-right text-gray-300">{usd(0)}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Total Equity</td>
              <td className="py-2 text-right font-semibold text-white">{usd(totalEquity)}</td>
            </tr>

            {/* Total Liabilities & Equity */}
            <tr className="border-t-4 border-gray-600">
              <td className="py-3 font-bold text-lg text-teal-400">TOTAL LIABILITIES & EQUITY</td>
              <td className="py-3 text-right font-bold text-lg text-teal-400">{usd(totalLiabilitiesEquity)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  function renderCashFlowStatement() {
    // Use cash flow forecast data if available
    const beginningCash = cashFlowData?.beginning_cash || 0;
    const operatingInflows = cashFlowData?.projected_inflows || 0;
    const operatingOutflows = cashFlowData?.projected_outflows || 0;
    const netOperating = operatingInflows - operatingOutflows;
    const investing = 0; // Placeholder
    const financing = 0; // Placeholder
    const netChange = cashFlowData?.net_cash_flow || netOperating + investing + financing;
    const endingCash = cashFlowData?.ending_cash || beginningCash + netChange;

    return (
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-8">
        <h2 className="text-2xl font-bold text-white mb-6">Cash Flow Statement</h2>

        {!cashFlowData && (
          <div className="mb-4 p-3 bg-yellow-900/20 border border-yellow-700 rounded text-yellow-400 text-sm">
            No cash flow forecast data available for the selected period. Displaying placeholder values.
          </div>
        )}

        <table className="w-full text-sm">
          <tbody>
            {/* Beginning Cash */}
            <tr>
              <td className="py-2 font-semibold text-white">Beginning Cash Balance</td>
              <td className="py-2 text-right font-semibold text-white">{usd(beginningCash)}</td>
            </tr>

            {/* Spacer */}
            <tr>
              <td className="py-2" colSpan={2}></td>
            </tr>

            {/* Operating Activities */}
            <tr>
              <td className="py-2 font-bold text-white">Cash Flows from Operating Activities</td>
              <td className="py-2 text-right"></td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Cash received from customers</td>
              <td className="py-1 text-right text-gray-300">{usd(operatingInflows)}</td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Cash paid to suppliers and employees</td>
              <td className="py-1 text-right text-gray-300">({usd(operatingOutflows)})</td>
            </tr>
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Net Cash from Operating Activities</td>
              <td className="py-2 text-right font-semibold text-white">{usd(netOperating)}</td>
            </tr>

            {/* Spacer */}
            <tr>
              <td className="py-2" colSpan={2}></td>
            </tr>

            {/* Investing Activities */}
            <tr>
              <td className="py-2 font-bold text-white">Cash Flows from Investing Activities</td>
              <td className="py-2 text-right"></td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Purchase of equipment</td>
              <td className="py-1 text-right text-gray-300">{usd(0)}</td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Sale of assets</td>
              <td className="py-1 text-right text-gray-300">{usd(0)}</td>
            </tr>
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Net Cash from Investing Activities</td>
              <td className="py-2 text-right font-semibold text-white">{usd(investing)}</td>
            </tr>

            {/* Spacer */}
            <tr>
              <td className="py-2" colSpan={2}></td>
            </tr>

            {/* Financing Activities */}
            <tr>
              <td className="py-2 font-bold text-white">Cash Flows from Financing Activities</td>
              <td className="py-2 text-right"></td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Proceeds from loans</td>
              <td className="py-1 text-right text-gray-300">{usd(0)}</td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Repayment of debt</td>
              <td className="py-1 text-right text-gray-300">{usd(0)}</td>
            </tr>
            <tr>
              <td className="py-1 pl-6 text-gray-300">Owner distributions</td>
              <td className="py-1 text-right text-gray-300">{usd(0)}</td>
            </tr>
            <tr className="border-t border-gray-700">
              <td className="py-2 pl-6 font-semibold text-white">Net Cash from Financing Activities</td>
              <td className="py-2 text-right font-semibold text-white">{usd(financing)}</td>
            </tr>

            {/* Spacer */}
            <tr>
              <td className="py-3" colSpan={2}></td>
            </tr>

            {/* Net Change */}
            <tr className="border-t-2 border-gray-600">
              <td className="py-2 font-bold text-teal-400">Net Change in Cash</td>
              <td className="py-2 text-right font-bold text-teal-400">{usd(netChange)}</td>
            </tr>

            {/* Ending Cash */}
            <tr className="border-t-4 border-gray-600">
              <td className="py-3 font-bold text-lg text-teal-400">Ending Cash Balance</td>
              <td className="py-3 text-right font-bold text-lg text-teal-400">{usd(endingCash)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      <div className="max-w-7xl mx-auto">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">
            Reports
          </Link>
          <span className="mx-2">/</span>
          <span className="text-white">Financial Statements</span>
        </div>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Financial Statements</h1>
          <p className="text-gray-400">
            View income statement, balance sheet, and cash flow statement for your business unit
          </p>
        </div>

        {/* Filters */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Business Unit
              </label>
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="input-field w-full"
              >
                {businessUnits.map((unit) => (
                  <option key={unit.unit_id} value={unit.unit_id}>
                    {unit.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Period
              </label>
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="input-field w-full"
              >
                {periods.map((period) => (
                  <option key={period.period_id} value={period.period_id}>
                    {period.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mb-6 border-b border-gray-800">
          <div className="flex space-x-8">
            <button
              onClick={() => setActiveTab("income")}
              className={`pb-4 px-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "income"
                  ? "border-teal-600 text-teal-400"
                  : "border-transparent text-gray-400 hover:text-gray-300"
              }`}
            >
              Income Statement
            </button>
            <button
              onClick={() => setActiveTab("balance")}
              className={`pb-4 px-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "balance"
                  ? "border-teal-600 text-teal-400"
                  : "border-transparent text-gray-400 hover:text-gray-300"
              }`}
            >
              Balance Sheet
            </button>
            <button
              onClick={() => setActiveTab("cashflow")}
              className={`pb-4 px-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "cashflow"
                  ? "border-teal-600 text-teal-400"
                  : "border-transparent text-gray-400 hover:text-gray-300"
              }`}
            >
              Cash Flow Statement
            </button>
          </div>
        </div>

        {/* Statement Content */}
        {loading ? (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-8 text-center text-gray-400">
            Loading financial data...
          </div>
        ) : (
          <>
            {activeTab === "income" && renderIncomeStatement()}
            {activeTab === "balance" && renderBalanceSheet()}
            {activeTab === "cashflow" && renderCashFlowStatement()}
          </>
        )}
      </div>
    </div>
  );
}
