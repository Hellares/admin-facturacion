// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFormContext } from 'react-hook-form';
import InvoiceFormPage from './InvoiceFormPage';
import { invoiceService } from '@/services/invoice.service';
import { useCompanyContextStore } from '@/stores/company-context.store';

vi.mock('@/services/invoice.service', () => ({
  invoiceService: { create: vi.fn().mockResolvedValue({ id: 1, numero_completo: 'F001-1' }) },
}));
vi.mock('@/services/catalog.service', () => ({
  catalogService: { getDetracciones: vi.fn().mockResolvedValue([{ codigo: '020', descripcion: 'Mantenimiento', porcentaje: 12 }]) },
}));
const linea = (unidad: string, precio: number) => ({
  codigo: '', descripcion: 'X', unidad, cantidad: 1, mto_precio_unitario: precio, tip_afe_igv: '10', porcentaje_igv: 18,
});
let lineas = [linea('ZZ', 1000)];
vi.mock('@/components/forms/ItemsTable', () => ({
  default: function Items() {
    const { setValue } = useFormContext();
    return (
      <button type="button" onClick={() => {
        setValue('detalles', lineas);
        setValue('client', { tipo_documento: '6', numero_documento: '20132373958', razon_social: 'CLIENTE SAC', direccion: 'AV 1' });
      }}>cargar</button>
    );
  },
}));

window.matchMedia ??= ((q: string) => ({
  matches: false, media: q, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function abrir(items: typeof lineas, configurada = true) {
  lineas = items;
  useCompanyContextStore.setState({
    selectedCompanyId: 1, selectedBranchId: 1, branches: [{ id: 1, series_factura: ['F001'] }],
    companies: [{ id: 1, codigo_detraccion: configurada ? '020' : null, cuenta_detraccion: configurada ? '00-741-123456' : null }],
  } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><InvoiceFormPage /></MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('cargar'));
}
async function emitir() {
  fireEvent.click(screen.getByRole('button', { name: /Emitir factura/ }));
  await waitFor(() => expect(invoiceService.create).toHaveBeenCalledTimes(1));
  return vi.mocked(invoiceService.create).mock.calls[0][0].detraccion;
}

describe('InvoiceFormPage: detracción por servicios', () => {
  it('servicio de más de S/ 700: sale con el código, la cuenta y el monto, solo sobre el servicio', async () => {
    abrir([linea('ZZ', 1000), linea('NIU', 500)]);
    await screen.findByText(/Detracción 020 \(12%\): S\/ 120\.00/);
    expect(await emitir()).toMatchObject({ codigo_bien_servicio: '020', cuenta_banco: '00-741-123456', porcentaje: 12, monto: 120 });
  }, 20000);

  it('al quitarla se emite sin detracción', async () => {
    abrir([linea('ZZ', 1000)]);
    await screen.findByText(/S\/ 120\.00/);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    await screen.findByText('Se quitó de esta factura.');
    expect(await emitir()).toBeUndefined();
  }, 20000);

  it('hasta S/ 700 o con productos no aplica', async () => {
    abrir([linea('ZZ', 700), linea('NIU', 5000)]);
    expect(await emitir()).toBeUndefined();
  }, 20000);

  it('sin configurar la empresa solo avisa', async () => {
    abrir([linea('ZZ', 1000)], false);
    await screen.findByText('Este servicio podría llevar detracción');
    expect(await emitir()).toBeUndefined();
  }, 20000);
});
