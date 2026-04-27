// No imports needed: web3, anchor, pg and more are globally available

describe("Habitos Tests", () => {

  const nombre_usuario = "TestUser";
  const owner = pg.wallet.publicKey;

  // ── Helpers de PDA (mismo patrón que el client.ts) ──
  function pdaPerfil(nombre: string) {
    return web3.PublicKey.findProgramAddressSync(
      [Buffer.from("perfil"), Buffer.from(nombre), owner.toBuffer()],
      pg.PROGRAM_ID
    );
  }

  function pdaHabito(nombre: string) {
    return web3.PublicKey.findProgramAddressSync(
      [Buffer.from("habito"), Buffer.from(nombre), owner.toBuffer()],
      pg.PROGRAM_ID
    );
  }

  // ── Test 1: Crear Perfil ──
  it("crear perfil", async () => {
    const [pda_perfil] = pdaPerfil(nombre_usuario);

    const txHash = await pg.program.methods
      .crearPerfil(nombre_usuario)
      .accounts({
        owner: owner,
        perfil: pda_perfil,
      })
      .rpc();

    console.log(`Perfil creado. Confirmar: solana confirm -v ${txHash}`);
    await pg.connection.confirmTransaction(txHash);

    // Verificar que la cuenta se creó correctamente
    const perfilAccount = await pg.program.account.perfilUsuario.fetch(pda_perfil);
    console.log("Nombre guardado:", perfilAccount.nombreUsuario);
    console.log("Puntos iniciales:", perfilAccount.puntosTotales.toString());

    assert(perfilAccount.nombreUsuario === nombre_usuario);
    assert(perfilAccount.puntosTotales.toNumber() === 0);
  });

  // ── Test 2: Crear Hábito ──
  it("crear habito", async () => {
    const [pda_habito] = pdaHabito("Leer");
    const [pda_perfil] = pdaPerfil(nombre_usuario);

    const txHash = await pg.program.methods
      .crearHabito("Leer", "Leer 30 minutos al día", 7)
      .accounts({
        owner: owner,
        habito: pda_habito,
        perfil: pda_perfil,
      })
      .rpc();

    console.log(`Hábito creado. Confirmar: solana confirm -v ${txHash}`);
    await pg.connection.confirmTransaction(txHash);

    const habitoAccount = await pg.program.account.habito.fetch(pda_habito);
    console.log("Hábito:", habitoAccount.nombre);
    console.log("Puntos por completar:", habitoAccount.puntosPorCompletar.toString());
    console.log("Frecuencia:", habitoAccount.frecuenciaDias);

    assert(habitoAccount.nombre === "Leer");
    assert(habitoAccount.frecuenciaDias === 7);
    assert(habitoAccount.rachaActual.toNumber() === 0);
  });

  // ── Test 3: Completar Hábito ──
  it("completar habito", async () => {
    const [pda_habito] = pdaHabito("Leer");
    const [pda_perfil] = pdaPerfil(nombre_usuario);

    const txHash = await pg.program.methods
      .completarHabito("Leer")
      .accounts({
        owner: owner,
        habito: pda_habito,
        perfil: pda_perfil,
      })
      .rpc();

    console.log(`Hábito completado. Confirmar: solana confirm -v ${txHash}`);
    await pg.connection.confirmTransaction(txHash);

    const habitoAccount = await pg.program.account.habito.fetch(pda_habito);
    const perfilAccount = await pg.program.account.perfilUsuario.fetch(pda_perfil);

    console.log("Racha actual:", habitoAccount.rachaActual.toString());
    console.log("Veces completado:", habitoAccount.vecesCompletado.toString());
    console.log("Puntos totales del perfil:", perfilAccount.puntosTotales.toString());

    assert(habitoAccount.rachaActual.toNumber() === 1);
    assert(habitoAccount.vecesCompletado.toNumber() === 1);
    assert(perfilAccount.puntosTotales.toNumber() > 0);
  });

  // ── Test 4: Eliminar Hábito ──
  it("eliminar habito", async () => {
    const [pda_habito] = pdaHabito("Leer");
    const [pda_perfil] = pdaPerfil(nombre_usuario);

    const txHash = await pg.program.methods
      .eliminarHabito("Leer")
      .accounts({
        owner: owner,
        habito: pda_habito,
        perfil: pda_perfil,
      })
      .rpc();

    console.log(`Hábito eliminado. Confirmar: solana confirm -v ${txHash}`);
    await pg.connection.confirmTransaction(txHash);

    // Verificar que el habito ya no existe en el perfil
    const perfilAccount = await pg.program.account.perfilUsuario.fetch(pda_perfil);
    console.log("Hábitos restantes:", perfilAccount.habitos.length);

    assert(perfilAccount.habitos.length === 0);
  });

});