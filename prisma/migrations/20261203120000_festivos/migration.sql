-- CreateTable
CREATE TABLE "festivo" (
    "fecha" DATE NOT NULL,
    "nombre" VARCHAR(255) NOT NULL DEFAULT '',

    CONSTRAINT "festivo_pkey" PRIMARY KEY ("fecha")
);

-- Festivos nacionales de España (se pueden añadir los autonómicos y locales desde la pantalla Plazos)
INSERT INTO "festivo" ("fecha", "nombre") VALUES
  ('2026-01-01', 'Año Nuevo'), ('2026-01-06', 'Epifanía del Señor'), ('2026-04-03', 'Viernes Santo'),
  ('2026-05-01', 'Fiesta del Trabajo'), ('2026-08-15', 'Asunción de la Virgen'), ('2026-10-12', 'Fiesta Nacional de España'),
  ('2026-11-01', 'Todos los Santos'), ('2026-12-08', 'Inmaculada Concepción'), ('2026-12-25', 'Natividad del Señor'),
  ('2027-01-01', 'Año Nuevo'), ('2027-01-06', 'Epifanía del Señor'), ('2027-03-26', 'Viernes Santo'),
  ('2027-05-01', 'Fiesta del Trabajo'), ('2027-08-15', 'Asunción de la Virgen'), ('2027-10-12', 'Fiesta Nacional de España'),
  ('2027-11-01', 'Todos los Santos'), ('2027-12-06', 'Día de la Constitución'), ('2027-12-08', 'Inmaculada Concepción'),
  ('2027-12-25', 'Natividad del Señor');
