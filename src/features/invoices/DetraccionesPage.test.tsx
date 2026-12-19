// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DetraccionesPage from './DetraccionesPage';
import { invoiceService } from '@/services/invoice.service';
import dayjs from '@/lib/dayjs';

vi.mock('@/services/invoice.service', () => ({ invoiceService: { getAll: vi.fn() } }));

window.matchMedia ??= ((q: string) => ({
  matches: false, media: q, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

it('pide el mes actual, lista por factura y avisa de las que no suman', async () => {
  const fila = (id: number, extra = {}) => ({
    id, numero_completo: `F001-${id}`, fecha_emision: '2026-12-19', moneda: 'PEN', estado_sunat: 'ACEPTADO',
    cliente: { razon_social: `CLIENTE ${id}`, numero_documento: '20132373958' }, totales: { total: 2500 },
    detraccion: { codigo_bien_servicio: '020', porcentaje: 12, monto: 300 + id }, ...extra,
  });
  vi.mocked(invoiceService.getAll).mockResolvedValue({
    success: true, data: [fila(3), fila(4, { nota_credito_total: 'FC01-1' })],
    pagination: { current_page: 1, last_page: 1, per_page: 15, total: 2 },
    meta: { detracciones: [{ moneda: 'PEN', facturas: 1, total: 2500, detraccion: 303 }] },
  } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><DetraccionesPage /></MemoryRouter>
    </QueryClientProvider>,
  );

  expect((await screen.findAllByText('S/ 303.00')).length).toBe(2); // la fila y el total
  expect(screen.getByText('S/ 304.00')).toBeTruthy();
  expect(screen.getByText('NC FC01-1')).toBeTruthy();
  expect(screen.getByText(/^1 factura\(s\) de la lista no suman/)).toBeTruthy();
  expect(invoiceService.getAll).toHaveBeenCalledWith(expect.objectContaining({
    con_detraccion: 1,
    fecha_desde: dayjs().startOf('month').format('YYYY-MM-DD'),
    fecha_hasta: dayjs().endOf('month').format('YYYY-MM-DD'),
  }));
}, 20000);
