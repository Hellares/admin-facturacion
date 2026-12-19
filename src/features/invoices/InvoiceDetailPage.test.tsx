// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import InvoiceDetailPage from './InvoiceDetailPage';
import { invoiceService } from '@/services/invoice.service';

vi.mock('@/services/invoice.service', () => ({ invoiceService: { getById: vi.fn() } }));
vi.mock('react-router-dom', async (orig) => ({ ...(await orig<object>()), useParams: () => ({ id: '350' }) }));

window.matchMedia ??= ((q: string) => ({
  matches: false, media: q, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

afterEach(cleanup);

function abrir(detraccion: object | null) {
  vi.mocked(invoiceService.getById).mockResolvedValue({
    id: 350, numero_completo: 'F001-3', fecha_emision: '2026-12-19', moneda: 'PEN', estado_sunat: 'ACEPTADO',
    detalles: [], totales: { gravada: 2118.64, igv: 381.36, total: 2500 }, detraccion,
    medios_pago: [{ tipo: 'TRAN', descripcion: 'Transferencia bancaria', monto: 1234, referencia: '998877', entidad_financiera: 'BCP' }],
  } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><InvoiceDetailPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('InvoiceDetailPage: detracción', () => {
  it('muestra servicio, monto, cuenta y neto', async () => {
    abrir({ codigo_bien_servicio: '020', descripcion_bien_servicio: 'Mantenimiento', porcentaje: 12, monto: 300, cuenta_banco: '00-741-123456' });
    await screen.findByText('Operación sujeta a detracción (SPOT)');
    for (const t of ['020 - Mantenimiento', 'S/ 300.00', '00-741-123456', 'S/ 2,200.00']) expect(screen.getByText(t)).toBeTruthy();
  }, 20000);

  it('sin detracción no aparece el cuadro', async () => {
    abrir(null);
    await screen.findAllByText('F001-3');
    expect(screen.queryByText(/sujeta a detracción/)).toBeNull();
    expect(screen.getByText('Transferencia bancaria · BCP · Op. 998877')).toBeTruthy();
    expect(screen.getByText('S/ 1,234.00')).toBeTruthy();
  }, 20000);
});
