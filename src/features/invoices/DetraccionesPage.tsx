import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Col, Row, Space, Statistic, Table, Tag, message } from 'antd';
import { FileExcelOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import PageHeader from '@/components/common/PageHeader';
import DateRangeFilter from '@/components/common/DateRangeFilter';
import DateCell from '@/components/common/DateCell';
import MoneyDisplay from '@/components/common/MoneyDisplay';
import SunatStatusBadge from '@/components/common/SunatStatusBadge';
import { useInvoices } from './hooks/useInvoices';
import { useTableFilters } from '@/hooks/useTableFilters';
import { invoiceService } from '@/services/invoice.service';
import { useCompanyContextStore } from '@/stores/company-context.store';
import { showApiError } from '@/lib/api-error';
import { formatMoney } from '@/utils/format';
import dayjs from '@/lib/dayjs';
import type { Invoice, InvoiceListParams } from '@/types/invoice.types';
import type { Moneda } from '@/types/common.types';

interface ResumenDetraccion { moneda: Moneda; facturas: number; total: number; detraccion: number }

const columns: ColumnsType<Invoice> = [
  { title: 'Fecha', dataIndex: 'fecha_emision', width: 100, render: (d: string) => <DateCell value={d} /> },
  { title: 'Factura', dataIndex: 'numero_completo', width: 140 },
  {
    title: 'Cliente',
    key: 'cliente',
    render: (_, r) => (
      <>
        <div>{r.cliente?.razon_social}</div>
        <div style={{ fontSize: 12, color: '#5b6573' }}>{r.cliente?.numero_documento}</div>
      </>
    ),
  },
  {
    title: 'Servicio',
    key: 'servicio',
    render: (_, r) => [r.detraccion?.codigo_bien_servicio, r.detraccion?.descripcion_bien_servicio].filter(Boolean).join(' - '),
  },
  { title: 'Total', key: 'total', width: 120, align: 'right', render: (_, r) => <MoneyDisplay amount={r.totales?.total ?? 0} moneda={r.moneda} /> },
  { title: '%', key: 'porcentaje', width: 60, align: 'right', render: (_, r) => `${r.detraccion?.porcentaje ?? 0}%` },
  { title: 'Detracción', key: 'detraccion', width: 120, align: 'right', render: (_, r) => <MoneyDisplay amount={r.detraccion?.monto ?? 0} moneda={r.moneda} strong /> },
  {
    title: 'Estado',
    key: 'estado',
    width: 150,
    render: (_, r) => (
      <Space direction="vertical" size={2}>
        <SunatStatusBadge status={r.estado_sunat} anulado={r.anulado} sunatInfo={r.sunat} />
        {r.nota_credito_total && <Tag color="orange">NC {r.nota_credito_total}</Tag>}
      </Space>
    ),
  },
];

export default function DetraccionesPage() {
  const navigate = useNavigate();
  const companyId = useCompanyContextStore((s) => s.selectedCompanyId);
  const [exporting, setExporting] = useState(false);
  const { dateRange, setDateRange, page, perPage, handlePageChange, getQueryParams } = useTableFilters({
    defaultDateRange: [dayjs().startOf('month').format('YYYY-MM-DD'), dayjs().endOf('month').format('YYYY-MM-DD')],
  });
  const params: InvoiceListParams = { ...getQueryParams(), con_detraccion: 1 };
  const { data, isLoading, isError } = useInvoices(params);
  const resumen = (data?.meta?.detracciones ?? []) as ResumenDetraccion[];
  const noSuman = (data?.pagination?.total ?? 0) - resumen.reduce((s, r) => s + r.facturas, 0);

  const handleExport = async () => {
    setExporting(true);
    try {
      await invoiceService.exportToExcel(params);
      message.success('Reporte descargado correctamente');
    } catch (err) {
      showApiError(err, 'Error al exportar reporte');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader title="Detracciones" subtitle="Facturas sujetas a detracción (SPOT), por fecha de emisión" />
      <Card
        title={<DateRangeFilter value={dateRange} onChange={setDateRange} />}
        extra={
          <Button type="primary" icon={<FileExcelOutlined />} loading={exporting} disabled={!companyId} onClick={handleExport}>
            Descargar Excel
          </Button>
        }
      >
        {(resumen.length ? resumen : [{ moneda: 'PEN' as Moneda, facturas: 0, total: 0, detraccion: 0 }]).map((r) => (
          <Row key={r.moneda} gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={8}><Statistic title="Facturas vigentes" value={r.facturas} /></Col>
            <Col xs={24} sm={8}><Statistic title="Total facturado" value={formatMoney(r.total, r.moneda)} /></Col>
            <Col xs={24} sm={8}><Statistic title="Total detracciones" value={formatMoney(r.detraccion, r.moneda)} /></Col>
          </Row>
        ))}
        {noSuman > 0 && (
          <div style={{ marginBottom: 12, fontSize: 12, color: '#5b6573' }}>
            {noSuman} factura(s) de la lista no suman en los totales: pendientes, rechazadas, dadas de baja o anuladas con nota de crédito.
          </div>
        )}
        <Table
          columns={columns}
          dataSource={data?.data}
          rowKey="id"
          loading={isLoading}
          scroll={{ x: 900 }}
          locale={{ emptyText: isError ? 'No se pudo cargar el reporte' : 'No hay facturas con detracción en estas fechas' }}
          pagination={{ current: page, pageSize: perPage, total: data?.pagination?.total, onChange: handlePageChange, showSizeChanger: true }}
          onRow={(r) => ({ onClick: () => navigate(`/invoices/${r.id}`), style: { cursor: 'pointer' } })}
        />
      </Card>
    </div>
  );
}
