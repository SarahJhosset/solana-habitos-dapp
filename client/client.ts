//////////////////// Imports ////////////////////
import { PublicKey } from "@solana/web3.js";

////////////////// Constantes ////////////////////
const nombre_usuario = "Habitos";
const owner = pg.wallet.publicKey;

//////////////////// Info del wallet ////////////////////
console.log("Mi dirección:", owner.toString());
const balance = await pg.connection.getBalance(owner);
console.log(`Mi balance: ${balance / web3.LAMPORTS_PER_SOL} SOL`);

//////////////////// OBTENER PDAs ////////////////////

//////////////////// Perfil ////////////////////
function pdaPerfil(nombre_usuario: string) {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("perfil"),        // Semilla 1: b"perfil"
      Buffer.from(nombre_usuario),  // Semilla 2: nombre del usuario -> String
      owner.toBuffer(),             // Semilla 3: wallet -> Pubkey
    ],
    pg.PROGRAM_ID
  );
}

//////////////////// Hábito ////////////////////
function pdaHabito(nombre_habito: string) {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("habito"),        // Semilla 1: b"habito"
      Buffer.from(nombre_habito),   // Semilla 2: nombre del hábito -> String
      owner.toBuffer(),             // Semilla 3: wallet -> Pubkey
    ],
    pg.PROGRAM_ID
  );
}

//////////////////// FUNCIONES CRUD ////////////////////

//////////////////// CREATE: Crear Perfil ////////////////////
async function crearPerfil(nombre_usuario: string) {
  const [pda_perfil] = pdaPerfil(nombre_usuario);

  const txHash = await pg.program.methods
    .crearPerfil(nombre_usuario)
    .accounts({
      owner: owner,
      perfil: pda_perfil,
    })
    .rpc();

  console.log("Perfil creado! txHash:", txHash);
}

//////////////////// CREATE: Crear Hábito ////////////////////
async function crearHabito(
  nombre: string,
  descripcion: string,
  frecuencia_dias: number
) {
  const [pda_habito] = pdaHabito(nombre);
  const [pda_perfil] = pdaPerfil(nombre_usuario);

  const txHash = await pg.program.methods
    .crearHabito(nombre, descripcion, frecuencia_dias)
    .accounts({
      owner: owner,
      habito: pda_habito,
      perfil: pda_perfil,
    })
    .rpc();

  console.log("Hábito creado! txHash:", txHash);
}

//////////////////// UPDATE: Completar Hábito ////////////////////
async function completarHabito(nombre: string) {
  const [pda_habito] = pdaHabito(nombre);
  const [pda_perfil] = pdaPerfil(nombre_usuario);

  const txHash = await pg.program.methods
    .completarHabito(nombre)
    .accounts({
      owner: owner,
      habito: pda_habito,
      perfil: pda_perfil,
    })
    .rpc();

  console.log("Hábito completado! txHash:", txHash);
}

//////////////////// DELETE: Eliminar Hábito ////////////////////
async function eliminarHabito(nombre: string) {
  const [pda_habito] = pdaHabito(nombre);
  const [pda_perfil] = pdaPerfil(nombre_usuario);

  const txHash = await pg.program.methods
    .eliminarHabito(nombre)
    .accounts({
      owner: owner,
      habito: pda_habito,
      perfil: pda_perfil,
    })
    .rpc();

  console.log("Hábito eliminado! txHash:", txHash);
}

//////////////////// READ: Ver Hábitos y Progreso ////////////////////
/*
  1. Obtener PDA del perfil
  2. Leer el vector de hábitos (PDAs)
  3. Por cada PDA, obtener la info del hábito
  4. Mostrar con console.log
*/
async function verHabitos() {
  const [pda_perfil] = pdaPerfil(nombre_usuario);

  try {
    const perfilAccount = await pg.program.account.perfilUsuario.fetch(
      pda_perfil
    );

    console.log("════════════════════════════════════");
    console.log(` Usuario: ${perfilAccount.nombreUsuario}`);
    console.log(` Puntos totales: ${perfilAccount.puntosTotales}`);
    console.log(` Hábitos registrados: ${perfilAccount.habitos.length}`);
    console.log("════════════════════════════════════");

    if (!perfilAccount.habitos || perfilAccount.habitos.length === 0) {
      console.log("No tienes hábitos registrados aún.");
      return;
    }

    for (let i = 0; i < perfilAccount.habitos.length; i++) {
      const habitoKey = perfilAccount.habitos[i];
      const habitoAccount = await pg.program.account.habito.fetch(habitoKey);

      // Calcular días desde la última vez completado
      const ahora = Math.floor(Date.now() / 1000);
      const diasDesdeUltimo =
        habitoAccount.ultimoCompletado.toNumber() === 0
          ? "Nunca completado"
          : `${Math.floor(
              (ahora - habitoAccount.ultimoCompletado.toNumber()) / 86400
            )} días atrás`;

      console.log(
        `\n Hábito #${i + 1}: ${habitoAccount.nombre}` +
          `\n   Descripción: ${habitoAccount.descripcion}` +
          `\n   Frecuencia: ${habitoAccount.frecuenciaDias} días/semana` +
          `\n   Puntos por completar: ${habitoAccount.puntosPorCompletar}` +
          `\n   Racha actual: ${habitoAccount.rachaActual} días` +
          `\n   Racha máxima: ${habitoAccount.rachaMaxima} días` +
          `\n   Veces completado: ${habitoAccount.vecesCompletado}` +
          `\n   Último completado: ${diasDesdeUltimo}` +
          `\n   Activo: ${habitoAccount.activo}` +
          `\n   PDA: ${habitoKey.toBase58()}`
      );
    }
  } catch (error) {
    console.error("Error leyendo hábitos:", error);
    if (error.message) console.error("Mensaje:", error.message);
    if (error.logs) console.error("Logs:", error.logs);
  }
}

//////////////////// READ: Ranking entre usuarios ////////////////////
async function verMiPosicion() {
  const [pda_perfil] = pdaPerfil(nombre_usuario);

  try {
    const perfilAccount = await pg.program.account.perfilUsuario.fetch(
      pda_perfil
    );

    // getProgramAccounts filtra todas las cuentas del tipo PerfilUsuario
    const todosLosPerfiles =
      await pg.program.account.perfilUsuario.all();

    // Ordenar por puntos de mayor a menor
    const ranking = todosLosPerfiles
      .sort(
        (a, b) =>
          b.account.puntosTotales.toNumber() -
          a.account.puntosTotales.toNumber()
      )
      .slice(0, 10); // Top 10

    console.log("\n ══ RANKING TOP 10 ══ ");
    ranking.forEach((perfil, index) => {
      const esTuyo =
        perfil.account.owner.toBase58() === owner.toBase58() ? " ← TÚ" : "";
      console.log(
        `${index + 1}. ${perfil.account.nombreUsuario}: ` +
          `${perfil.account.puntosTotales} pts${esTuyo}`
      );
    });
  } catch (error) {
    console.error("Error cargando ranking:", error);
  }
}

//////////////////// Datos para probar si funciona: ////////////////////

// --- PASO 1: Crear tu perfil (solo una vez) ---
// await crearPerfil(nombre_usuario);

// --- PASO 2: Crear hábitos ---
// await crearHabito("Leer", "Leer 30 minutos al día", 7);
// await crearHabito("Gym", "Ir al gimnasio", 5);
// await crearHabito("Estudiar", "Estudiar Solana 1 hora", 6);

// --- PASO 3: Marcar hábitos como completados ---
// await completarHabito("Leer");
// await completarHabito("Gym");

// --- PASO 4: Ver progreso ---
// await verHabitos();

// --- PASO 5: Ver ranking ---
// await verMiPosicion();

// --- Eliminar un hábito ---
// await eliminarHabito("Gym");