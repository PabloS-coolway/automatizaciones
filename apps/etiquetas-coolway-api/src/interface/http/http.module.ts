import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { tmpdir } from 'node:os';
import { coreProviders } from '../../core.providers';
import { LabelsController } from './labels.controller';
import { MaestroController } from '../../maestro/interface/http/maestro.controller';
import { MaestroQuery } from '../../maestro/application/maestro-query.service';
import { MaestroExcelSerializer } from '../../maestro/infrastructure/maestro-excel-serializer';
import { AuthModule } from '../../auth/auth.module';
import { DestinationsController } from '../../destinos/interface/http/destinations.controller';
import { PodaController } from '../../poda/interface/http/poda.controller';
import { SurtidosController } from '../../surtidos/interface/http/surtidos.controller';
import { RrhhController } from '../../rrhh/interface/http/rrhh.controller';
import { FichajeAppController, FichajeAppGuard } from '../../rrhh/interface/http/fichaje-app.controller';
import { FichajeAppService } from '../../rrhh/application/fichaje-app.service';
import { TabletController } from '../../rrhh/interface/http/tablet.controller';
import { JornadaPanelController } from '../../rrhh/interface/http/jornada-panel.controller';
import { TabletService } from '../../rrhh/application/tablet.service';
import { JornadaPanelService } from '../../rrhh/application/jornada-panel.service';
import { JORNADA_ADMIN_REPOSITORY } from '../../rrhh/application/jornada-admin.port';
import { PrismaJornadaAdminRepository } from '../../rrhh/infrastructure/prisma-jornada-admin.repository';
import { TABLET_REPOSITORY } from '../../rrhh/application/tablet.port';
import { PrismaTabletRepository } from '../../rrhh/infrastructure/prisma-tablet.repository';
import { ActividadController } from '../../actividad/interface/http/actividad.controller';
import { ActivityQueryService } from '../../actividad/application/activity-query.service';
import { ImportUsuariosController } from './import-usuarios.controller';
import { ImportFichasController } from '../../rrhh/interface/http/import-fichas.controller';
import { ImportFichasService } from '../../rrhh/application/import-fichas.service';
import { FICHAS_IMPORT_REPOSITORY } from '../../rrhh/application/fichas-import.port';
import { PrismaFichasImportRepository } from '../../rrhh/infrastructure/prisma-fichas-import.repository';
import { ImportListadoPersonalService } from '../../rrhh/application/import-listado-personal.service';
import { LISTADO_PERSONAL_REPOSITORY } from '../../rrhh/application/listado-personal.port';
import { PrismaListadoPersonalRepository } from '../../rrhh/infrastructure/prisma-listado-personal.repository';
import { ConvenioPermisosController } from '../../rrhh/interface/http/convenio-permisos.controller';
import { ConvenioPermisosService } from '../../rrhh/application/convenio-permisos.service';
import { CONVENIO_PERMISOS_REPOSITORY } from '../../rrhh/application/convenio-permisos.port';
import { PrismaConvenioPermisosRepository } from '../../rrhh/infrastructure/prisma-convenio-permisos.repository';
import { RegistroLegalController } from '../../rrhh/interface/http/registro-legal.controller';
import { RegistroLegalService } from '../../rrhh/application/registro-legal.service';

/** Módulo de la API HTTP: auth (guards globales) + proveedores comunes + subida de ficheros + controladores. */
@Module({
  imports: [AuthModule, MulterModule.register({ dest: tmpdir() })],
  controllers: [LabelsController, MaestroController, DestinationsController, PodaController, SurtidosController, RrhhController, ActividadController, ImportUsuariosController, ImportFichasController, ConvenioPermisosController, FichajeAppController, TabletController, JornadaPanelController, RegistroLegalController],
  providers: [
    ...coreProviders,
    FichajeAppService,
    RegistroLegalService,
    FichajeAppGuard,
    TabletService,
    JornadaPanelService,
    PrismaJornadaAdminRepository,
    { provide: JORNADA_ADMIN_REPOSITORY, useExisting: PrismaJornadaAdminRepository },
    PrismaTabletRepository,
    { provide: TABLET_REPOSITORY, useExisting: PrismaTabletRepository },
    MaestroQuery,
    MaestroExcelSerializer,
    ActivityQueryService,
    ImportFichasService,
    PrismaFichasImportRepository,
    { provide: FICHAS_IMPORT_REPOSITORY, useExisting: PrismaFichasImportRepository },
    ImportListadoPersonalService,
    PrismaListadoPersonalRepository,
    { provide: LISTADO_PERSONAL_REPOSITORY, useExisting: PrismaListadoPersonalRepository },
    ConvenioPermisosService,
    PrismaConvenioPermisosRepository,
    { provide: CONVENIO_PERMISOS_REPOSITORY, useExisting: PrismaConvenioPermisosRepository },
  ],
})
export class HttpModule {}
