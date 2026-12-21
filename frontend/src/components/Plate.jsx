import { useTranslation } from 'react-i18next'

/*
  Egyptian number plate: a light-blue band ("مصر" / "EGYPT") over a white body,
  letters on the right and numbers on the left — that order holds on the real
  plate whatever the page language, so the plate is always laid out right-to-left.
*/

const ARABIC = /[؀-ۿ]/
const DIGIT = /[0-9٠-٩]/
const toIndic = (s) => s.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d])

export function splitPlate(raw) {
  const text = String(raw || '').trim()
  if (!text) return null
  let letters = ''
  let digits = ''
  for (const ch of text) {
    if (DIGIT.test(ch)) digits += ch
    else if (/[\p{L}]/u.test(ch)) letters += ch
  }
  const arabic = ARABIC.test(letters)
  return {
    // Arabic plates print their letters spaced apart; Latin ones read as a block.
    letters: arabic ? [...letters].join(' ') : letters.toUpperCase(),
    digits: arabic ? toIndic(digits) : digits,
  }
}

const SIZES = {
  xs: { box: 'min-w-[4.75rem] rounded-[5px] border-[1.5px]', band: 'px-1 text-[7px] leading-[10px]', body: 'text-[12px] leading-[18px]' },
  sm: { box: 'min-w-[6.5rem] rounded-md border-2', band: 'px-1.5 text-[8px] leading-[12px]', body: 'text-[15px] leading-6' },
  md: { box: 'min-w-[9rem] rounded-lg border-2', band: 'px-2 text-[10px] leading-[14px]', body: 'text-xl leading-8' },
  lg: { box: 'min-w-[14rem] rounded-[10px] border-[2.5px]', band: 'px-3 text-xs leading-5', body: 'text-3xl leading-[3rem]' },
}

export default function Plate({ value, size = 'sm', className = '' }) {
  const { t } = useTranslation()
  const parts = splitPlate(value)
  if (!parts) return <span className="text-slate-400">—</span>
  const s = SIZES[size] || SIZES.sm
  const both = parts.letters && parts.digits
  return (
    <span
      role="img"
      aria-label={`${t('plateLabel')} ${value}`}
      dir="rtl"
      className={`inline-grid shrink-0 grid-rows-[auto_1fr] overflow-hidden border-slate-900 bg-white align-middle font-display text-slate-950 dark:border-slate-950 ${s.box} ${className}`}
    >
      <span aria-hidden="true" className={`flex justify-between bg-eg-plate font-bold text-slate-950 ${s.band}`}>
        <span>مصر</span>
        <span>EGYPT</span>
      </span>
      <span aria-hidden="true" className={`grid text-center font-bold ${both ? 'grid-cols-2' : ''} ${s.body}`}>
        {parts.letters && <span className="whitespace-nowrap px-1.5">{parts.letters}</span>}
        {parts.digits && <span dir="ltr" className={`whitespace-nowrap px-1.5 ${both ? 'border-s-2 border-slate-900' : ''}`}>{parts.digits}</span>}
      </span>
    </span>
  )
}

/* A car in a list: the plate first (how the workshop actually identifies it), then make and model. */
export function VehicleTag({ label, plate, size = 'xs', className = '' }) {
  // The API label is "make model - plate"; the plate is drawn separately, so drop it from the text.
  const raw = String(label || '').trim()
  const suffix = plate ? ` - ${plate}` : ''
  const name = (suffix && raw.endsWith(suffix) ? raw.slice(0, -suffix.length) : raw === plate ? '' : raw).trim()
  if (!plate && !name) return <span className="text-slate-400">—</span>
  return (
    <span className={`inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 align-middle ${className}`}>
      {plate && <Plate value={plate} size={size} />}
      {name && <bdi className="whitespace-nowrap text-slate-600 dark:text-slate-300">{name}</bdi>}
    </span>
  )
}
