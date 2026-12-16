# Diseño · AUTO-58

- `GET /rrhh/registro/export?ambito=sociedad&cif=A46048799&desde&hasta`. Se identifica por el CIF y no por un id
  interno: es lo que conoce RRHH y deja el nombre del fichero legible.
- Los códigos de un CIF salen de `listCompanies()` (AUTO-50 ya trae `cif`); no hace falta otra consulta.
- La web agrupa `GET /rrhh/maestros/empresas` por CIF. Solo lo pide si el usuario gestiona la plantilla (el encargado
  no tiene permiso ni esos ámbitos).
- Un resultado incompleto se tiene que notar: una empresa sin CIF no entra en ninguna sociedad, y por eso se avisa con
  sus códigos. Se arregla importando el listado de personal, que casa cada empresa con su CIF.
