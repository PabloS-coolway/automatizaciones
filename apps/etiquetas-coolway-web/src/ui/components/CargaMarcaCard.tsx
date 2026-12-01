import { useMemo, useState } from 'react';
import { Button, Card, Form, Spinner } from 'react-bootstrap';
import { FileEarmarkExcel, Upload } from 'react-bootstrap-icons';
import {
  MARCA_LABEL,
  MOTIVO_NO_CARGADA_LABEL,
  type CorreccionCodigoDto,
  type EanEnOtroProductoDto,
  type ImportBrandReportDto,
  type Marca,
  type NoCargadaDto,
} from '@yorga/contracts';
import { maestroGateway } from '../composition';
import { FileDropzone } from './FileDropzone';
import { Column, DataTable, useMemoryTable } from './table';

/** Orden del selector: primero las marcas nuevas, que son las que se cargan con este Excel. */
const MARCAS_SELECTOR: Marca[] = ['ULANKA', 'MUSSE_CLOUD', 'COOLWAY'];

/** Lo que NO ha entrado. Filtrable por motivo y modelo: así Silvia corrige su Excel por lotes. */
function TablaNoCargadas({ filas }: { filas: NoCargadaDto[] }) {
  const columns = useMemo<Column<NoCargadaDto>[]>(
    () => [
      { key: 'fila', label: 'fila', value: (f) => f.fila ?? null, align: 'end' },
      { key: 'style', label: 'modelo', value: (f) => f.style, render: (f) => <strong>{f.style}</strong> },
      { key: 'color', label: 'color', value: (f) => f.color },
      { key: 'ref', label: 'ref.', value: (f) => f.ref },
      { key: 'size', label: 'talla', value: (f) => f.size },
      {
        key: 'motivo',
        label: 'motivo',
        value: (f) => MOTIVO_NO_CARGADA_LABEL[f.motivo],
        render: (f) => (
          <>
            {MOTIVO_NO_CARGADA_LABEL[f.motivo]}
            {f.detalle && <div className="text-secondary">{f.detalle}</div>}
          </>
        ),
      },
    ],
    [],
  );
  const model = useMemoryTable(filas, columns);
  return <DataTable model={model} allRows={filas} rowKey={(f) => `${f.fila}-${f.ref}-${f.size}-${f.motivo}`} />;
}

/** Códigos que cambian respecto a lo que ya había: cambian etiquetas futuras, así que se enseñan siempre. */
function TablaCorrecciones({ filas }: { filas: CorreccionCodigoDto[] }) {
  const columns = useMemo<Column<CorreccionCodigoDto>[]>(
    () => [
      { key: 'style', label: 'modelo', value: (c) => c.style, render: (c) => <strong>{c.style}</strong> },
      { key: 'color', label: 'color', value: (c) => c.color },
      { key: 'ref', label: 'ref.', value: (c) => c.ref },
      { key: 'size', label: 'talla', value: (c) => c.size },
      { key: 'codigo', label: 'código', value: (c) => c.codigo },
      { key: 'antes', label: 'antes', value: (c) => c.antes },
      { key: 'despues', label: 'ahora', value: (c) => c.despues, render: (c) => <strong>{c.despues}</strong> },
    ],
    [],
  );
  const model = useMemoryTable(filas, columns);
  return <DataTable model={model} allRows={filas} rowKey={(c) => `${c.ref}-${c.size}-${c.codigo}`} />;
}

function AvisosEan({ avisos }: { avisos: EanEnOtroProductoDto[] }) {
  return (
    <ul className="small mb-0">
      {avisos.map((a) => (
        <li key={`${a.ean13}-${a.cargada.ref}-${a.cargada.size}-${a.enMaestro.ref}`}>
          <strong>{a.ean13}</strong>: {a.cargada.style} {a.cargada.color} {a.cargada.ref} talla {a.cargada.size} — ya está en{' '}
          {a.enMaestro.style} {a.enMaestro.color} {a.enMaestro.ref} talla {a.enMaestro.size} ({MARCA_LABEL[a.enMaestro.marca]})
        </li>
      ))}
    </ul>
  );
}

/**
 * REQ-013 / AUTO-45 · Carga del Excel de códigos de UNA marca (Ulanka, Musse&Cloud…). La marca se elige
 * siempre a mano —no se adivina— porque decide en qué maestro se guardan los códigos.
 */
export function CargaMarcaCard({ onCargado }: { onCargado: () => void }) {
  const [marca, setMarca] = useState<Marca | ''>('');
  const [fichero, setFichero] = useState<File[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [informe, setInforme] = useState<ImportBrandReportDto | null>(null);

  async function cargar() {
    if (!marca || fichero.length === 0) return;
    setCargando(true);
    setError('');
    setInforme(null);
    try {
      setInforme(await maestroGateway.importBrandCodes(marca, fichero[0]));
      setFichero([]);
      onCargado();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  const n = (v: number) => v.toLocaleString('es-ES');

  return (
    <Card className="mb-4">
      <Card.Body className="p-4">
        <Card.Title className="mb-1">Cargar códigos de una marca</Card.Title>
        <p className="text-secondary small">
          Elige la marca y sube su Excel de códigos (columnas <strong>MODELO</strong> o STYLE, <strong>COLOR</strong>,{' '}
          <strong>REF</strong>, <strong>SIZE</strong>, <strong>EAN</strong> y, si la marca lo tiene, <strong>UPC</strong>). Se guarda
          por ref + talla: añade lo nuevo y corrige lo que cambie, <strong>sin borrar nada</strong>. Lo que no esté claro (sin
          referencia, códigos repetidos en otro producto…) no se carga y te lo listamos para que lo corrijas en el Excel.
        </p>

        <Form.Group className="mb-3" style={{ maxWidth: 320 }}>
          <Form.Label className="small fw-semibold" htmlFor="carga-marca">
            Marca
          </Form.Label>
          <Form.Select id="carga-marca" value={marca} onChange={(e) => setMarca(e.target.value as Marca | '')}>
            <option value="">Elige la marca…</option>
            {MARCAS_SELECTOR.map((m) => (
              <option key={m} value={m}>
                {MARCA_LABEL[m]}
              </option>
            ))}
          </Form.Select>
        </Form.Group>

        <FileDropzone
          title="Excel de códigos"
          hint="p. ej. modelos_EAN13 Y UPC-81.xlsm"
          accept=".xlsx,.xlsm"
          files={fichero}
          onFiles={setFichero}
          icon={<FileEarmarkExcel />}
        />
        <Button className="btn-brand mt-3" disabled={cargando || !marca || fichero.length === 0} onClick={cargar}>
          {cargando ? (
            <>
              <Spinner as="span" size="sm" animation="border" className="me-2" /> Cargando códigos…
            </>
          ) : (
            <>
              <Upload className="me-2" aria-hidden="true" /> Cargar códigos{marca ? ` de ${MARCA_LABEL[marca]}` : ''}
            </>
          )}
        </Button>

        {error && <div className="summary warn mt-3">⚠ {error}</div>}

        {informe && (
          <>
            <div className={`summary ${informe.noCargadas.length ? 'warn' : 'ok'} mt-3`}>
              <strong>{MARCA_LABEL[informe.marca]}</strong> · {n(informe.filasLeidas)} filas leídas · {n(informe.altas)} tallas
              nuevas · {n(informe.completadas)} completadas · {n(informe.correcciones.length)} códigos corregidos ·{' '}
              {n(informe.sinCambios)} sin cambios
              {informe.noCargadas.length ? ` · ${n(informe.noCargadas.length)} sin cargar` : ''} ·{' '}
              <strong>
                {n(informe.totalMarca)} SKU de {MARCA_LABEL[informe.marca]} en el maestro
              </strong>
            </div>

            {informe.correcciones.length > 0 && (
              <div className="conversion-box mt-2">
                <div className="small text-secondary mb-2">
                  <strong>Estos códigos han cambiado</strong> respecto a lo que había en el maestro. A partir de ahora las
                  etiquetas saldrán con el código nuevo: compruébalo.
                </div>
                <TablaCorrecciones filas={informe.correcciones} />
              </div>
            )}

            {informe.noCargadas.length > 0 && (
              <div className="missing-box mt-2">
                <div className="small text-secondary mb-2">
                  Esto del Excel <strong>no ha entrado</strong> en el maestro. Esas tallas saldrán como faltantes al generar
                  etiquetas: corrígelo en el Excel y vuelve a cargarlo.
                </div>
                <TablaNoCargadas filas={informe.noCargadas} />
              </div>
            )}

            {informe.avisosEan.length > 0 && (
              <div className="missing-box mt-2">
                <div className="small text-secondary mb-2">
                  <strong>Aviso:</strong> estos EAN sí han entrado, pero el maestro ya los tenía en otro producto. Revisa cuál es
                  el bueno.
                </div>
                <AvisosEan avisos={informe.avisosEan} />
              </div>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  );
}
