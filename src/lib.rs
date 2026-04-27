use anchor_lang::prelude::*;

declare_id!("9WRZGDF7rRoSEzsU7XRfnTUytY2tPoCHsgAJee8i5Ti"); 
#[program]
pub mod habitos {
    use super::*;

    /////////////////////////// INSTRUCCIONES ///////////////////////////

    /////////////////////////// Crear Perfil ///////////////////////////
    pub fn crear_perfil(context: Context<NuevoPerfil>, nombre_usuario: String) -> Result<()> {
        let owner_id = context.accounts.owner.key();

        context.accounts.perfil.set_inner(PerfilUsuario {
            owner: owner_id,
            nombre_usuario: nombre_usuario.clone(),
            puntos_totales: 0,
            habitos: Vec::<Pubkey>::new(),
        });

        msg!(
            "Perfil '{}' creado exitosamente! Owner: {}",
            nombre_usuario,
            owner_id
        );

        Ok(())
    }

    /////////////////////////// Crear Hábito ///////////////////////////
    pub fn crear_habito(
        context: Context<NuevoHabito>,
        nombre: String,
        descripcion: String,
        frecuencia_dias: u8, // Cuántos días por semana se debe cumplir (1-7)
    ) -> Result<()> {
        require!(
            context.accounts.perfil.owner == context.accounts.owner.key(),
            Errores::NoEresElOwner
        );

        require!(
            frecuencia_dias >= 1 && frecuencia_dias <= 7,
            Errores::FrecuenciaInvalida
        );

        let clock = Clock::get()?; // Obtener el timestamp actual de la blockchain

        let habito = Habito {
            owner: context.accounts.owner.key(),
            nombre: nombre.clone(),
            descripcion,
            frecuencia_dias,
            puntos_por_completar: (frecuencia_dias as u64) * 10, // Más días = más puntos
            racha_actual: 0,
            racha_maxima: 0,
            veces_completado: 0,
            ultimo_completado: 0,       // Timestamp 0 = nunca completado
            fecha_creacion: clock.unix_timestamp,
            activo: true,
        };

        context.accounts.habito.set_inner(habito);

        // Agregar el PDA del hábito al vector del perfil (igual que biblioteca.libros)
        context
            .accounts
            .perfil
            .habitos
            .push(context.accounts.habito.key());

        msg!(
            "Hábito '{}' creado! Puntos por completar: {}",
            nombre,
            (frecuencia_dias as u64) * 10
        );

        Ok(())
    }

    /////////////////////////// Completar Hábito ///////////////////////////
    pub fn completar_habito(context: Context<ModificarHabito>, nombre: String) -> Result<()> {
        require!(
            context.accounts.perfil.owner == context.accounts.owner.key(),
            Errores::NoEresElOwner
        );

        let clock = Clock::get()?;
        let ahora = clock.unix_timestamp;
        let habito = &mut context.accounts.habito;
        let perfil = &mut context.accounts.perfil;

        require!(habito.activo, Errores::HabitoInactivo);

        // --- Logica de Streaks ---
        // Un día = 86400 segundos
        let un_dia: i64 = 86_400;
        let dos_dias: i64 = 172_800;

        if habito.ultimo_completado == 0 {
            // Primera vez que se completa
            habito.racha_actual = 1;
        } else {
            let diferencia = ahora - habito.ultimo_completado;

            if diferencia < un_dia {
                // Ya fue completado hoy, no se cuenta doble
                return err!(Errores::YaCompletadoHoy);
            } else if diferencia <= dos_dias {
                // Completado ayer o hoy: continúa la racha 
                habito.racha_actual += 1;
            } else {
                // Pasaron más de 2 días: racha rota  — penalización
                let dias_perdidos = (diferencia / un_dia) as u64;
                let penalizacion = dias_perdidos * 5;

                if perfil.puntos_totales >= penalizacion {
                    perfil.puntos_totales -= penalizacion;
                } else {
                    perfil.puntos_totales = 0;
                }

                msg!(
                    "Racha rota! Días perdidos: {}. Penalización: {} puntos",
                    dias_perdidos,
                    penalizacion
                );

                habito.racha_actual = 1; // Reinicia racha
            }
        }

        if habito.racha_actual > habito.racha_maxima {
            habito.racha_maxima = habito.racha_actual;
        }

        // --- Calcular Puntos con Bonus de Racha ---
        // Bonus: +10% de puntos extra por cada 7 días de racha
        let semanas_de_racha = habito.racha_actual / 7;
        let bonus_multiplicador = 1 + semanas_de_racha; // ej: 2x si llevas 7 días
        let puntos_ganados = habito.puntos_por_completar * bonus_multiplicador;

        perfil.puntos_totales += puntos_ganados;
        habito.veces_completado += 1;
        habito.ultimo_completado = ahora;

        msg!(
            "Hábito '{}' completado! Racha: {} días. Puntos ganados: {}. Total: {}",
            nombre,
            habito.racha_actual,
            puntos_ganados,
            perfil.puntos_totales
        );

        Ok(())
    }

    /////////////////////////// Eliminar Hábito ///////////////////////////
    pub fn eliminar_habito(context: Context<EliminarHabito>, nombre: String) -> Result<()> {
        require!(
            context.accounts.perfil.owner == context.accounts.owner.key(),
            Errores::NoEresElOwner
        );

        let perfil = &mut context.accounts.perfil;

        require!(
            perfil.habitos.contains(&context.accounts.habito.key()),
            Errores::HabitoNoExiste
        );

        let mut pos = 0;
        for i in 0..perfil.habitos.len() {
            if perfil.habitos[i] == context.accounts.habito.key() {
                pos = i;
                break;
            }
        }

        perfil.habitos.remove(pos);

        msg!(
            "Hábito '{}' eliminado del perfil!",
            nombre
        );

        Ok(())
    }
}

/////////////////////////// CÓDIGOS DE ERROR ///////////////////////////
#[error_code]
pub enum Errores {
    #[msg("Error: no eres el propietario de este perfil")]
    NoEresElOwner,
    #[msg("Error: la frecuencia debe estar entre 1 y 7 días")]
    FrecuenciaInvalida,
    #[msg("Error: este hábito no existe en tu perfil")]
    HabitoNoExiste,
    #[msg("Error: el hábito ya fue completado hoy")]
    YaCompletadoHoy,
    #[msg("Error: el hábito está inactivo")]
    HabitoInactivo,
}

/////////////////////////// CUENTAS ///////////////////////////

/////////////////////////// PerfilUsuario ///////////////////////////
#[account]
#[derive(InitSpace)]
pub struct PerfilUsuario {
    pub owner: Pubkey,

    #[max_len(50)]
    pub nombre_usuario: String,

    pub puntos_totales: u64,

    #[max_len(20)] // Máximo 20 hábitos por usuario
    pub habitos: Vec<Pubkey>,
}

/////////////////////////// Hábito ///////////////////////////
#[account]
#[derive(InitSpace)]
pub struct Habito {
    pub owner: Pubkey,

    #[max_len(60)]
    pub nombre: String,

    #[max_len(200)]
    pub descripcion: String,

    pub frecuencia_dias: u8,
    pub puntos_por_completar: u64,
    pub racha_actual: u64,
    pub racha_maxima: u64,
    pub veces_completado: u64,
    pub ultimo_completado: i64, // Unix timestamp
    pub fecha_creacion: i64,    // Unix timestamp
    pub activo: bool,
}

/////////////////////////// CONTEXTOS ///////////////////////////

/////////////////////////// NuevoPerfil ///////////////////////////
/// Instrucción: crear_perfil
#[derive(Accounts)]
#[instruction(nombre_usuario: String)]
pub struct NuevoPerfil<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + PerfilUsuario::INIT_SPACE,
        seeds = [b"perfil", nombre_usuario.as_bytes(), owner.key().as_ref()],
        bump
    )]
    pub perfil: Account<'info, PerfilUsuario>,

    pub system_program: Program<'info, System>,
}

/////////////////////////// NuevoHabito ///////////////////////////
/// Instrucción: crear_habito
#[derive(Accounts)]
#[instruction(nombre: String)]
pub struct NuevoHabito<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + Habito::INIT_SPACE,
        seeds = [b"habito", nombre.as_bytes(), owner.key().as_ref()],
        bump
    )]
    pub habito: Account<'info, Habito>,

    #[account(mut)]
    pub perfil: Account<'info, PerfilUsuario>,

    pub system_program: Program<'info, System>,
}

/////////////////////////// ModificarHabito ///////////////////////////
/// Instrucción: completar_habito
#[derive(Accounts)]
pub struct ModificarHabito<'info> {
    pub owner: Signer<'info>,

    #[account(mut)]
    pub habito: Account<'info, Habito>,

    #[account(mut)]
    pub perfil: Account<'info, PerfilUsuario>,
}

/////////////////////////// EliminarHabito ///////////////////////////
/// Instrucción: eliminar_habito — cierra la cuenta y devuelve SOL al owner
#[derive(Accounts)]
pub struct EliminarHabito<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        close = owner
    )]
    pub habito: Account<'info, Habito>,

    #[account(mut)]
    pub perfil: Account<'info, PerfilUsuario>,
}