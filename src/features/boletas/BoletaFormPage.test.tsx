// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFormContext } from 'react-hook-form';
import BoletaFormPage from './BoletaFormPage';
import { boletaService } from '@/services/boleta.service';
import { useCompanyContextStore } from '@/stores/company-context.store';

vi.mock('@/services/boleta.service', () => ({
  boletaService: { create: vi.fn().mockResolvedValue({ id: 1, numero_completo: 'B001-1' }) },
}));
// Un producto ya cargado: aquí solo interesa el cliente
vi.mock('@/components/forms/ItemsTable', () => ({
  default: function Items() {
    const { setValue } = useFormContext();
    return (
      <button type="button" onClick={() => setValue('detalles', [{
        codigo: 'P1', descripcion: 'Producto', unidad: 'NIU', cantidad: 1, mto_precio_unitario: 50, tip_afe_igv: '10', porcentaje_igv: 18,
      }])}>cargar producto</button>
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

function abrir() {
  useCompanyContextStore.setState({
    selectedCompanyId: 1, selectedBranchId: 1, branches: [{ id: 1, series_boleta: ['B001'] }],
  } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><BoletaFormPage /></MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('cargar producto'));
}
const emitir = () => fireEvent.click(screen.getByRole('button', { name: /Emitir boleta/ }));

describe('BoletaFormPage: cliente vacío', () => {
  it('sin documento ni nombre emite a CLIENTE VARIOS', async () => {
    abrir();
    emitir();
    await waitFor(() => expect(boletaService.create).toHaveBeenCalledTimes(1));
    expect(vi.mocked(boletaService.create).mock.calls[0][0].client).toMatchObject({
      tipo_documento: '0', numero_documento: '00000000', razon_social: 'CLIENTE VARIOS',
    });
  }, 20000);

  it('el botón Boleta simple reemplaza al cliente escrito y emite', async () => {
    abrir();
    fireEvent.change(screen.getByPlaceholderText('DNI: 8 dígitos'), { target: { value: '4047623' } });
    fireEvent.click(screen.getByText('Documento del cliente'));
    expect(screen.queryByDisplayValue('00000000')).toBeNull(); // la etiqueta no acciona el botón
    fireEvent.click(screen.getByRole('button', { name: 'Boleta simple' }));
    expect(screen.getByDisplayValue('00000000')).toBeTruthy();
    expect(screen.getByDisplayValue('CLIENTE VARIOS')).toBeTruthy();
    expect(boletaService.create).not.toHaveBeenCalled();
    emitir();
    await waitFor(() => expect(boletaService.create).toHaveBeenCalledTimes(1));
    expect(vi.mocked(boletaService.create).mock.calls[0][0].client.tipo_documento).toBe('0');
  }, 20000);

  it('con documento y sin nombre no emite: pide el nombre', async () => {
    abrir();
    fireEvent.change(screen.getByPlaceholderText('DNI: 8 dígitos'), { target: { value: '4047623' } });
    emitir();
    await waitFor(() => expect(screen.getByText('Requerido')).toBeTruthy());
    expect(boletaService.create).not.toHaveBeenCalled();
  }, 20000);
});
