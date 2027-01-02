// لوجوهات الماركات بلون واحد (من مكتبتي car-logos وcar-brand-logos). اللوجوهات علامات تجارية لأصحابها،
// وموجودة هنا عشان العميل يعرف الماركة بس. الملف بيتحمّل لوحده لما القسم يظهر.
const files = import.meta.glob('../assets/cars/*.{svg,png}', { eager: true, query: '?inline', import: 'default' })

const NAMES = {
  chery: ['شيري'], mg: ['إم جي'], byd: ['بي واي دي'], geely: ['جيلي'], changan: ['شانجان'], haval: ['هافال'],
  jetour: ['جيتور'], baic: ['بايك'], jac: ['جاك'], brilliance: ['بريليانس'],
  hyundai: ['هيونداي', 'هيونداى'], kia: ['كيا'], daewoo: ['دايو'], ssangyong: ['سانج يونج'],
  toyota: ['تويوتا'], nissan: ['نيسان'], mitsubishi: ['ميتسوبيشي'], honda: ['هوندا'], mazda: ['مازدا'], suzuki: ['سوزوكي'], subaru: ['سوبارو'],
  'mercedes-benz': ['مرسيدس', 'mercedes'], bmw: ['بي إم دبليو'], audi: ['أودي'], volkswagen: ['فولكس فاجن', 'فولكس', 'vw'], opel: ['أوبل'],
}

// «أودي» و«اودى» واحد، و«Mercedes Benz» زي «mercedes-benz»
const key = (s) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^a-z0-9\u0621-\u064a]/g, '')

const BY_NAME = {}
for (const [slug, names] of Object.entries(NAMES)) {
  const url = files[`../assets/cars/${slug}.svg`] || files[`../assets/cars/${slug}.png`]
  for (const n of [slug, ...names]) BY_NAME[key(n)] = url
}

export const logoOf = (make) => BY_NAME[key(make)]
