import React, { useState, useEffect } from 'react';
import { Table, Button, Input, Select, Card, Badge, Space, Tooltip, Modal } from 'antd';
import { SearchOutlined, ReloadOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';

interface EndpointData {
  id: string;
  name: string;
  hostname: string;
  ipAddress?: string;
  customerName: string;
  status: 'online' | 'offline' | 'maintenance';
  osType?: string;
  lastSeen: string;
  agentVersion?: string;
  vulnerabilityCount?: number;
  acronisDeepLink?: string;
}

interface RMMMenuGridProps {
  onRefresh?: () => Promise<EndpointData[]>;
  onEndpointAction?: (endpointId: string, action: string) => Promise<void>;
}

export const RMMMenuGrid: React.FC<RMMMenuGridProps> = ({ 
  onRefresh, 
  onEndpointAction 
}) => {
  const [endpoints, setEndpoints] = useState<EndpointData[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');

  const handleRefresh = async () => {
    if (!onRefresh) return;
    
    setLoading(true);
    try {
      const data = await onRefresh();
      setEndpoints(data);
    } catch (error) {
      console.error('Failed to refresh endpoint data:', error);
      Modal.error({
        title: 'Refresh Failed',
        content: 'Failed to refresh endpoint data. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEndpointAction = async (endpointId: string, action: string) => {
    if (!onEndpointAction) return;

    try {
      await onEndpointAction(endpointId, action);
      await handleRefresh(); // Refresh data after action
    } catch (error) {
      console.error(`Failed to perform action ${action} on endpoint ${endpointId}:`, error);
      Modal.error({
        title: 'Action Failed',
        content: `Failed to perform action: ${action}. Please try again.`,
      });
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      online: { color: 'success', text: 'Online' },
      offline: { color: 'error', text: 'Offline' },
      maintenance: { color: 'warning', text: 'Maintenance' },
    };
    
    const config = statusConfig[status as keyof typeof statusConfig] || { color: 'default', text: status };
    return <Badge status={config.color as any} text={config.text} />;
  };

  const openAcronisConsole = (endpoint: EndpointData) => {
    if (endpoint.acronisDeepLink) {
      window.open(endpoint.acronisDeepLink, '_blank', 'noopener,noreferrer');
    }
  };

  const columns: ColumnsType<EndpointData> = [
    {
      title: 'Endpoint Name',
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name),
      filteredValue: searchText ? [searchText] : null,
      onFilter: (value, record) => {
        const search = value as string;
        return record.name.toLowerCase().includes(search.toLowerCase()) ||
               record.hostname.toLowerCase().includes(search.toLowerCase());
      },
      render: (text, record) => (
        <div>
          <div style={{ fontWeight: 'bold' }}>{text}</div>
          <div style={{ fontSize: '12px', color: '#666' }}>{record.hostname}</div>
        </div>
      ),
    },
    {
      title: 'Customer',
      dataIndex: 'customerName',
      key: 'customerName',
      sorter: (a, b) => a.customerName.localeCompare(b.customerName),
      filteredValue: customerFilter !== 'all' ? [customerFilter] : null,
      onFilter: (value, record) => record.customerName === value,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status) => getStatusBadge(status),
      filteredValue: statusFilter !== 'all' ? [statusFilter] : null,
      onFilter: (value, record) => record.status === value,
      filters: [
        { text: 'Online', value: 'online' },
        { text: 'Offline', value: 'offline' },
        { text: 'Maintenance', value: 'maintenance' },
      ],
    },
    {
      title: 'IP Address',
      dataIndex: 'ipAddress',
      key: 'ipAddress',
      render: (ip) => ip || 'N/A',
    },
    {
      title: 'OS Type',
      dataIndex: 'osType',
      key: 'osType',
      render: (os) => os || 'Unknown',
    },
    {
      title: 'Last Seen',
      dataIndex: 'lastSeen',
      key: 'lastSeen',
      sorter: (a, b) => new Date(a.lastSeen).getTime() - new Date(b.lastSeen).getTime(),
      render: (date) => new Date(date).toLocaleString(),
    },
    {
      title: 'Vulnerabilities',
      dataIndex: 'vulnerabilityCount',
      key: 'vulnerabilityCount',
      render: (count) => {
        if (!count || count === 0) return <span style={{ color: '#52c41a' }}>None</span>;
        if (count < 5) return <span style={{ color: '#faad14' }}>{count}</span>;
        return <span style={{ color: '#f5222d' }}>{count}</span>;
      },
      sorter: (a, b) => (a.vulnerabilityCount || 0) - (b.vulnerabilityCount || 0),
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="View in Acronis Console">
            <Button
              size="small"
              type="primary"
              ghost
              onClick={() => openAcronisConsole(record)}
              disabled={!record.acronisDeepLink}
            >
              View
            </Button>
          </Tooltip>
          <Tooltip title="Refresh Endpoint Data">
            <Button
              size="small"
              onClick={() => handleEndpointAction(record.id, 'refresh')}
            >
              Refresh
            </Button>
          </Tooltip>
          <Tooltip title="Mark for Maintenance">
            <Button
              size="small"
              onClick={() => handleEndpointAction(record.id, 'maintenance')}
              disabled={record.status === 'maintenance'}
            >
              Maintenance
            </Button>
          </Tooltip>
        </Space>
      ),
    },
  ];

  const uniqueCustomers = [...new Set(endpoints.map(e => e.customerName))].sort();

  useEffect(() => {
    handleRefresh();
  }, []);

  return (
    <Card 
      title="RMM Endpoint Management" 
      extra={
        <Space>
          <Button 
            icon={<ReloadOutlined />} 
            onClick={handleRefresh}
            loading={loading}
          >
            Refresh
          </Button>
        </Space>
      }
    >
      <div style={{ marginBottom: 16 }}>
        <Space>
          <Input
            placeholder="Search endpoints..."
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 200 }}
          />
          <Select
            placeholder="Filter by customer"
            value={customerFilter}
            onChange={setCustomerFilter}
            style={{ width: 200 }}
          >
            <Select.Option value="all">All Customers</Select.Option>
            {uniqueCustomers.map(customer => (
              <Select.Option key={customer} value={customer}>
                {customer}
              </Select.Option>
            ))}
          </Select>
          <Select
            placeholder="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 150 }}
          >
            <Select.Option value="all">All Status</Select.Option>
            <Select.Option value="online">Online</Select.Option>
            <Select.Option value="offline">Offline</Select.Option>
            <Select.Option value="maintenance">Maintenance</Select.Option>
          </Select>
        </Space>
      </div>
      
      <Table
        columns={columns}
        dataSource={endpoints}
        rowKey="id"
        loading={loading}
        pagination={{
          total: endpoints.length,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total, range) => `${range[0]}-${range[1]} of ${total} endpoints`,
          pageSizeOptions: ['10', '25', '50', '100'],
          defaultPageSize: 25,
        }}
        scroll={{ x: 1200 }}
        size="middle"
      />
    </Card>
  );
};

export default RMMMenuGrid;