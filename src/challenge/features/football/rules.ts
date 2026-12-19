import { BANK_POINTS, BANK_QUESTIONS, FOOTBALL_DEFAULTS as D } from "./logic";

/** 60 → دقيقة, 120 → دقيقتين, otherwise seconds. */
const duration = (sec: number) => (sec === 60 ? "دقيقة" : sec === 120 ? "دقيقتين" : `${sec} ثانية`);
import type { BankMode, SubId } from "./types";

type Opts = { total: number; bankMode?: BankMode; bankSec?: number };

/** One line of a round type's points card: what happens, and what it scores. */
export type PointLine = { when: string; points: string };

/**
 * What the TV shows before a round type starts, so every player knows it:
 * key numbers, the rules, and how points are scored. Written from the spec
 * and the host's answers (see the plan doc).
 */
export type SubBrief = { facts: string[]; rules: string[]; points: PointLine[] };

export function subBrief(id: SubId, o: Opts): SubBrief {
  switch (id) {
    case "habd":
      return {
        facts: [`${o.total} جولات`, "الجواب رقم"],
        rules: ["سؤال صعب جوابه رقم.", "كل فريق يعطي تقديره.", "بعدها ينكشف الجواب الصحيح، ونشوف مين الأقرب."],
        points: [
          { when: "الأقرب للجواب", points: "+1" },
          { when: "الرقم بالضبط", points: "+2" },
          { when: "نفس القرب", points: "+1 لكل فريق" },
        ],
      };
    case "acting":
      return {
        facts: [`${o.total} أدوار`, `${D.actingSec} ثانية للتمثيل`, `${D.stealSec} ثواني للسرقة`],
        rules: [
          "لاعب من الفريق يشوف اسم لاعب كورة ويمثّله لفريقه.",
          "ممنوع الكلام، وممنوع تحريك الشفايف، وممنوع رقم القميص بالأصابع.",
          `إذا ما عرفه فريقه، الفريق الثاني عنده ${D.stealSec} ثواني يجاوب.`,
          "الفرق تتناوب على الأدوار.",
        ],
        points: [
          { when: "فريقه يعرفه", points: "+1" },
          { when: "الخصم يعرفه بعده", points: "+1 للخصم" },
        ],
      };
    case "password":
      return {
        facts: [`${o.total} جولات`, `${D.passwordSec} ثانية للتلميح والجواب`, "كلمة وحدة"],
        rules: [
          "لاعب من كل فريق يشوف صورة لاعب كورة.",
          `دور كل فريق ${D.passwordSec} ثانية بس، فيها التلميح (كلمة وحدة) والجواب مع بعض.`,
          "ممنوع ذكر النادي أو رقم القميص أو اسم اللاعب.",
          "الفرق تتناوب لين أحد يعرفه.",
        ],
        points: [{ when: "اللي يعرف اللاعب", points: "+1" }],
      };
    case "auction":
      return {
        facts: [`${o.total} جولات`, `${D.auctionSec} ثانية للإجابة`],
        rules: [
          "لاعب من كل فريق يجي يشوف السؤال عند المقدّم، والسؤال ما يطلع على الشاشة.",
          `الفريقين يتزايدون: كم إجابة صحيحة يقدرون يقولونها في ${D.auctionSec} ثانية؟`,
          "كل مزايدة لازم تكون أعلى من اللي قبلها، أو الفريق ينسحب.",
          "اللي يفوز بالمزاد يطلع سؤاله على الشاشة، ولازم يحقق رقمه.",
        ],
        points: [
          { when: "حقق رقمه", points: "+1" },
          { when: "ما حقق رقمه", points: "+1 للخصم" },
        ],
      };
    case "commentator":
      return {
        facts: [`${o.total} جولات`, "مقطع صوت"],
        rules: ["نشغّل مقطع صوت معلق يوصف هدف.", "اعرفوا اللقطة من الصوت."],
        points: [{ when: "اللي يعرف اللقطة", points: "+1" }],
      };
    case "bank": {
      const turns = o.bankMode === "B" ? 2 : 3;
      return {
        facts: [turns === 2 ? "دورين لكل فريق" : "3 أدوار لكل فريق", `${BANK_QUESTIONS} سؤال أو ${duration(o.bankSec ?? D.bankSec)} للدور`],
        rules: [
          "أسئلة سريعة، ولاعبين الفريق يتناوبون.",
          `الدور يخلص بعد ${BANK_QUESTIONS} سؤال أو ${duration(o.bankSec ?? D.bankSec)}، اللي يجي أول.`,
          "كل جواب صح يضاعف الرصيد: 1، 2، 4، 8… والجواب الغلط يصفّره.",
          "قولوا «بنك» عشان تحفظون الرصيد.",
          "إذا خلص الوقت، الرصيد اللي ما انحفظ يضيع.",
        ],
        points: [
          { when: "الأعلى في البنك بالمجموع", points: `+${BANK_POINTS}` },
          { when: "تعادل", points: `+${BANK_POINTS} لكل فريق` },
        ],
      };
    }
    case "who":
      return {
        facts: [`${o.total} جولات`, "5 تلميحات", `منع ${D.whoLockMs / 1000} ثانية`],
        rules: [
          "تلميحات عن لاعب تنكشف وحدة وحدة، والأول هو الأصعب.",
          "تقدرون تخمّنون بعد أي تلميح.",
          `الجواب الغلط: فريقك ممنوع يجاوب ${D.whoLockMs / 1000} ثانية بعد التلميح الجاي، والأفضلية للخصم.`,
          "إذا الخصم جاوب غلط وأنتم ممنوعين، ينفك عنكم المنع: جاوبوا أو اطلبوا التلميح الجاي.",
        ],
        points: [1, 2, 3, 4, 5].map((n) => ({ when: `بعد التلميح ${n}`, points: `+${6 - n}` })),
      };
    case "career":
      return {
        facts: [`${o.total} جولات`],
        rules: ["المقدّم يقول مسيرة لاعب نادي نادي، ويطلع شعار كل نادي على الشاشة.", "اعرفوا مين اللاعب.", "كل ما عرفتوه بدري، أحسن."],
        points: [
          { when: "قبل ما تنكشف آخر محطة", points: "+2" },
          { when: "بعد ما تنكشف كل المحطات", points: "+1" },
        ],
      };
  }
}

/** All of a round type's rules as plain lines (for the host panel). */
export function subRules(id: SubId, o: Opts): string[] {
  const b = subBrief(id, o);
  return [...b.rules, ...b.points.map((p) => `${p.when}: ${p.points}`)];
}
