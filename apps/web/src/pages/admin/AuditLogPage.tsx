import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

interface AuditLogEntry {
  log_id: string;
  table_name: string;
  record_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  old_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  changed_by: string | null;
  changed_at: string;
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  // Filters
  const [tableNames, setTableNames] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('all');
  const [selectedAction, setSelectedAction] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchRecordId, setSearchRecordId] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const itemsPerPage = 50;

  // Fetch distinct table names for filter dropdown
  useEffect(() => {
    const fetchTableNames = async () => {
      const { data, error } = await supabase
        .from('audit_log')
        .select('table_name')
        .order('table_name');

      if (data && !error) {
        const uniqueTables = Array.from(new Set(data.map(row => row.table_name)));
        setTableNames(uniqueTables);
      }
    };

    fetchTableNames();
  }, []);

  // Fetch audit logs with filters
  useEffect(() => {
    fetchLogs();
  }, [currentPage, selectedTable, selectedAction, dateFrom, dateTo, searchRecordId]);

  const fetchLogs = async () => {
    setLoading(true);

    let query = supabase
      .from('audit_log')
      .select('*', { count: 'exact' });

    // Apply filters
    if (selectedTable !== 'all') {
      query = query.eq('table_name', selectedTable);
    }

    if (selectedAction !== 'all') {
      query = query.eq('action', selectedAction);
    }

    if (dateFrom) {
      query = query.gte('changed_at', new Date(dateFrom).toISOString());
    }

    if (dateTo) {
      const endOfDay = new Date(dateTo);
      endOfDay.setHours(23, 59, 59, 999);
      query = query.lte('changed_at', endOfDay.toISOString());
    }

    if (searchRecordId) {
      query = query.ilike('record_id', `%${searchRecordId}%`);
    }

    // Pagination and sorting
    const from = (currentPage - 1) * itemsPerPage;
    const to = from + itemsPerPage - 1;

    const { data, error, count } = await query
      .order('changed_at', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Error fetching audit logs:', error);
    } else {
      setLogs(data || []);
      setTotalCount(count || 0);
    }

    setLoading(false);
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getActionBadgeClass = (action: string) => {
    switch (action) {
      case 'INSERT':
        return 'bg-emerald-900/50 text-emerald-300';
      case 'UPDATE':
        return 'bg-blue-900/50 text-blue-300';
      case 'DELETE':
        return 'bg-red-900/50 text-red-300';
      default:
        return 'bg-gray-800 text-gray-300';
    }
  };

  const toggleRowExpansion = (logId: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(logId)) {
      newExpanded.delete(logId);
    } else {
      newExpanded.add(logId);
    }
    setExpandedRows(newExpanded);
  };

  const exportToCSV = async () => {
    // Fetch all matching records (no pagination for export)
    let query = supabase
      .from('audit_log')
      .select('*');

    if (selectedTable !== 'all') {
      query = query.eq('table_name', selectedTable);
    }

    if (selectedAction !== 'all') {
      query = query.eq('action', selectedAction);
    }

    if (dateFrom) {
      query = query.gte('changed_at', new Date(dateFrom).toISOString());
    }

    if (dateTo) {
      const endOfDay = new Date(dateTo);
      endOfDay.setHours(23, 59, 59, 999);
      query = query.lte('changed_at', endOfDay.toISOString());
    }

    if (searchRecordId) {
      query = query.ilike('record_id', `%${searchRecordId}%`);
    }

    const { data, error } = await query.order('changed_at', { ascending: false });

    if (error || !data) {
      console.error('Error fetching data for export:', error);
      return;
    }

    // Convert to CSV
    const headers = ['Timestamp', 'Table', 'Action', 'Record ID', 'Changed By', 'Old Values', 'New Values'];
    const csvRows = [headers.join(',')];

    data.forEach(log => {
      const row = [
        `"${formatTimestamp(log.changed_at)}"`,
        `"${log.table_name}"`,
        `"${log.action}"`,
        `"${log.record_id}"`,
        `"${log.changed_by || 'N/A'}"`,
        `"${JSON.stringify(log.old_values || {}).replace(/"/g, '""')}"`,
        `"${JSON.stringify(log.new_values || {}).replace(/"/g, '""')}"`,
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit_log_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSelectedTable('all');
    setSelectedAction('all');
    setDateFrom('');
    setDateTo('');
    setSearchRecordId('');
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-8">
      {/* Breadcrumb */}
      <div className="mb-4 text-sm text-gray-400">
        <span className="hover:text-teal-400 cursor-pointer">Admin</span>
        <span className="mx-2">/</span>
        <span className="text-gray-200">Audit Log</span>
      </div>

      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-gray-100">Audit Log</h1>
        <button
          onClick={exportToCSV}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
        >
          Export to CSV
        </button>
      </div>

      {/* Filters */}
      <div className="bg-gray-900 rounded-lg border border-gray-800 p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          {/* Table Name Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Table Name
            </label>
            <select
              value={selectedTable}
              onChange={(e) => {
                setSelectedTable(e.target.value);
                setCurrentPage(1);
              }}
              className="input-field w-full"
            >
              <option value="all">All Tables</option>
              {tableNames.map(table => (
                <option key={table} value={table}>{table}</option>
              ))}
            </select>
          </div>

          {/* Action Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Action
            </label>
            <select
              value={selectedAction}
              onChange={(e) => {
                setSelectedAction(e.target.value);
                setCurrentPage(1);
              }}
              className="input-field w-full"
            >
              <option value="all">All Actions</option>
              <option value="INSERT">INSERT</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
            </select>
          </div>

          {/* Date From */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setCurrentPage(1);
              }}
              className="input-field w-full"
            />
          </div>

          {/* Date To */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Date To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setCurrentPage(1);
              }}
              className="input-field w-full"
            />
          </div>
        </div>

        {/* Search Record ID */}
        <div className="flex gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Search Record ID
            </label>
            <input
              type="text"
              value={searchRecordId}
              onChange={(e) => {
                setSearchRecordId(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Enter record ID..."
              className="input-field w-full"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={resetFilters}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {/* Results Info */}
      <div className="mb-4 text-sm text-gray-400">
        Showing {logs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
        {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} entries
      </div>

      {/* Table */}
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-gray-400">No audit log entries found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-800 border-b border-gray-700">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                    Timestamp
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                    Table
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                    Action
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                    Record ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                    Changed By
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                    Changes
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {logs.map((log) => (
                  <>
                    <tr
                      key={log.log_id}
                      onClick={() => toggleRowExpansion(log.log_id)}
                      className="hover:bg-gray-800/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {formatTimestamp(log.changed_at)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {log.table_name}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span
                          className={`inline-flex px-2 py-1 text-xs font-semibold rounded ${getActionBadgeClass(
                            log.action
                          )}`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300 font-mono">
                        {log.record_id}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {log.changed_by || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-400">
                        {expandedRows.has(log.log_id) ? (
                          <span className="text-teal-400">Click to collapse</span>
                        ) : (
                          <span className="text-teal-400">Click to expand</span>
                        )}
                      </td>
                    </tr>
                    {expandedRows.has(log.log_id) && (
                      <tr className="bg-gray-950">
                        <td colSpan={6} className="px-4 py-4">
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* Old Values */}
                            <div>
                              <h4 className="text-sm font-semibold text-gray-300 mb-2">
                                Old Values
                              </h4>
                              <pre className="bg-gray-950 border border-gray-800 rounded p-3 text-xs text-gray-300 overflow-x-auto">
                                <code>
                                  {JSON.stringify(log.old_values, null, 2)}
                                </code>
                              </pre>
                            </div>
                            {/* New Values */}
                            <div>
                              <h4 className="text-sm font-semibold text-gray-300 mb-2">
                                New Values
                              </h4>
                              <pre className="bg-gray-950 border border-gray-800 rounded p-3 text-xs text-gray-300 overflow-x-auto">
                                <code>
                                  {JSON.stringify(log.new_values, null, 2)}
                                </code>
                              </pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 rounded-lg transition-colors"
          >
            Previous
          </button>

          <div className="text-sm text-gray-400">
            Page {currentPage} of {totalPages}
          </div>

          <button
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed text-gray-300 rounded-lg transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
