import xteer from '../assets/oils/xteer-g500.webp'
import xteerSmall from '../assets/oils/xteer-g500-640.webp'
import stark from '../assets/oils/stark.webp'
import starkSmall from '../assets/oils/stark-640.webp'
import shell from '../assets/oils/shell-helix.webp'
import shellSmall from '../assets/oils/shell-helix-640.webp'
import atf from '../assets/oils/xteer-atf.webp'
import atfSmall from '../assets/oils/xteer-atf-640.webp'
import mixed from '../assets/oils/mixed-oils-coolant.webp'
import mixedSmall from '../assets/oils/mixed-oils-coolant-640.webp'

// الصور الجاهزة لقسم الزيوت. المفاتيح هي نفسها قيم image في SiteContentDefaults::OILS،
// وأي قيمة تانية بتبقى لينك صورة مرفوعة من لوحة التحكم.
export const OIL_PHOTOS = {
  stark: { src: stark, small: starkSmall },
  'xteer-atf': { src: atf, small: atfSmall },
  'xteer-g500': { src: xteer, small: xteerSmall },
  'shell-helix': { src: shell, small: shellSmall },
  'mixed-oils-coolant': { src: mixed, small: mixedSmall },
}
