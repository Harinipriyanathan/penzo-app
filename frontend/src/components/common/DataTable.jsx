import React from 'react';
import { ArrowUpDown, ChevronDown, ChevronRight } from 'lucide-react';
import EmptyState from './EmptyState';
import LoadingState from './LoadingState';

export default function DataTable({
  columns,
  data = [],
  keyField = 'id',
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription,
  emptyAction,
  sortBy,
  sortOrder = 'desc',
  onSort,
  expandedRowId,
  onToggleExpand,
  renderExpanded,
  footer,
}) {
  if (loading) return <LoadingState />;
  if (!data || data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div>
      <div className="table-responsive">
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: 13.5,
          }}
        >
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-main)' }}>
              {renderExpanded && <th style={{ width: 38, padding: '12px 10px' }} />}
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={{
                    textAlign: col.align || 'left',
                    padding: '12px 16px',
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    cursor: col.sortable && onSort ? 'pointer' : 'default',
                  }}
                  onClick={() => col.sortable && onSort && onSort(col.key)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {col.label}
                    {col.sortable && onSort && (
                      <ArrowUpDown
                        size={13}
                        style={{
                          opacity: sortBy === col.key ? 1 : 0.4,
                          color: sortBy === col.key ? 'var(--color-primary)' : 'inherit',
                          transform: sortBy === col.key && sortOrder === 'asc' ? 'rotate(180deg)' : 'none',
                        }}
                      />
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row) => {
              const rowId = row[keyField];
              const isExpanded = expandedRowId === rowId;
              return (
                <React.Fragment key={rowId}>
                  <tr
                    onClick={() => renderExpanded && onToggleExpand && onToggleExpand(rowId)}
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      cursor: renderExpanded ? 'pointer' : 'default',
                      background: isExpanded ? 'var(--bg-main)' : 'transparent',
                      transition: 'background var(--transition-fast)',
                    }}
                    onMouseEnter={(e) => {
                      if (!isExpanded) e.currentTarget.style.background = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!isExpanded) e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    {renderExpanded && (
                      <td style={{ padding: '12px 10px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </td>
                    )}
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        style={{
                          textAlign: col.align || 'left',
                          padding: '13px 16px',
                          verticalAlign: 'middle',
                        }}
                      >
                        {col.render ? col.render(row) : row[col.key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                  {renderExpanded && isExpanded && (
                    <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-main)' }}>
                      <td colSpan={columns.length + 1} style={{ padding: '16px 22px' }}>
                        {renderExpanded(row)}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
