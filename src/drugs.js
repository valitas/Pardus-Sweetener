// Drug and stim level clocks, shared by the nav and combat screens.
//
// Levels decay on fixed UTC ticks, not from the moment of use. The hourly
// tick is xx:59:03 in Artemis and Orion, and xx:29:03 in Pegasus. Drugs and
// green stim chips (resid 29, "Stim Chip") lose one level on that tick, so
// one unit adds one hour measured from the latest tick. Refined stims lose
// one level on both minutes in every universe, so one unit adds 30 minutes:
// Capri (30), Crimson (31), Amber (32).
//
// A refined stim's special effect is a separate wall clock: 15 minutes per
// chip from the moment it is taken. It can still be running after the stim
// level has decayed, which is when drugs can be taken again.

const Drugs = (function() {
	'use strict';

	const ONE_HOUR = 60 * 60 * 1000;
	const HALF_HOUR = 30 * 60 * 1000;
	const EFFECT_DURATION = 15 * 60 * 1000;

	const STIM_TITLE = {
		29: 'Stim Chip',
		30: 'Capri Stim',
		31: 'Crimson Stim',
		32: 'Amber Stim'
	};

	function stimTitle( resid ) {
		return STIM_TITLE[ Number( resid ) ] || null;
	}

	function isRefinedStim( resid ) {
		const id = Number( resid );
		return id === 30 || id === 31 || id === 32;
	}

	function drugReadKeys( ukey ) {
		return [
			ukey + 'drugTimerLast',
			ukey + 'drugTimerClear',
			ukey + 'extraDrug',
			ukey + 'doctor'
		];
	}

	function stimReadKeys( ukey ) {
		return [
			ukey + 'stimTimerLast',
			ukey + 'stimTimerClear',
			ukey + 'stimEffectClear',
			ukey + 'extraStim',
			ukey + 'doctor'
		];
	}

	// Artemis and Orion hourly tick is minute 59. Pegasus is minute 29.
	function tickMinute( ukey ) {
		return ukey === 'p' ? 29 : 59;
	}

	// Latest tick at or before `now`. `period` is one hour or half an hour.
	// Stepping a half hour from either universe anchor lands on :29:03 and
	// :59:03, which is the refined-stim grid in every universe.
	function lastTick( now, ukey, period ) {
		const anchor = new Date( now );
		anchor.setUTCHours( 0, tickMinute( ukey ), 3, 0 );
		const tick = anchor.getTime();
		return tick + period * Math.floor( ( now - tick ) / period );
	}

	// Doctor slows how fast the hidden level rises. Primary counts one level
	// per two units, secondary one per four. The remainder is kept so the
	// next dose can complete a level. The first odd unit still counts.
	function compensateDoctor( amount, doctorType, extra ) {
		let factor = 0;
		if ( doctorType === 'Primary' )
			factor = 2;
		else if ( doctorType === 'Secondary' )
			factor = 4;

		if ( !( extra > 0 ) )
			extra = 0;

		if ( factor > 1 ) {
			const leftover = ( amount + extra ) % factor;
			amount -= Math.floor( ( amount + extra ) * ( 1 / factor ) );
			return [ amount, leftover ];
		}
		return [ amount, extra ];
	}

	function advance( clearAt, now, ukey, amount, period ) {
		if ( !( amount > 0 ) )
			return clearAt || 0;
		if ( clearAt > now )
			return clearAt + amount * period;
		return lastTick( now, ukey, period ) + amount * period;
	}

	function recordDrugs( data, ukey, amount, now ) {
		const clearKey = ukey + 'drugTimerClear';
		const extraKey = ukey + 'extraDrug';
		if ( data[ clearKey ] == null )
			data[ clearKey ] = 0;
		if ( data[ extraKey ] == null )
			data[ extraKey ] = 0;

		const compensated = compensateDoctor(
			amount, data[ ukey + 'doctor' ], data[ extraKey ] );
		data[ extraKey ] = compensated[ 1 ];
		data[ clearKey ] = advance(
			data[ clearKey ], now, ukey, compensated[ 0 ], ONE_HOUR );
		data[ ukey + 'drugTimerLast' ] = now;
	}

	function recordStims( data, ukey, resid, amount, now ) {
		resid = Number( resid );
		const refined = isRefinedStim( resid );
		if ( resid !== 29 && !refined )
			return;

		const clearKey = ukey + 'stimTimerClear';
		const extraKey = ukey + 'extraStim';
		const effectKey = ukey + 'stimEffectClear';
		if ( data[ clearKey ] == null )
			data[ clearKey ] = 0;
		if ( data[ extraKey ] == null )
			data[ extraKey ] = 0;

		const taken = amount;
		const compensated = compensateDoctor(
			amount, data[ ukey + 'doctor' ], data[ extraKey ] );
		data[ extraKey ] = compensated[ 1 ];
		data[ clearKey ] = advance(
			data[ clearKey ], now, ukey, compensated[ 0 ],
			refined ? HALF_HOUR : ONE_HOUR );
		data[ ukey + 'stimTimerLast' ] = now;

		// The effect follows chips actually swallowed, not the doctor-reduced
		// level. An effect that is still running is extended.
		if ( refined && taken > 0 ) {
			const effectClear = data[ effectKey ] || 0;
			const base = effectClear > now ? effectClear : now;
			data[ effectKey ] = base + taken * EFFECT_DURATION;
		}
	}

	return {
		stimTitle: stimTitle,
		isRefinedStim: isRefinedStim,
		drugReadKeys: drugReadKeys,
		stimReadKeys: stimReadKeys,
		recordDrugs: recordDrugs,
		recordStims: recordStims
	};
})();
