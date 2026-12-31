"use strict";

// Verified attendance names for this event, exported using the lookup site's name mask.
const confirmedAttendanceByGroup = {
  g1: [
    {"district":"114","name":"唐O","systemName":"焦OO君","days":"sat"},
    {"district":"124","name":"石O美","systemName":"李O岑","days":"both"},
    {"district":"124","name":"賴O珍","systemName":"林OO霞","days":"both"},
    {"district":"125","name":"巫O皿","systemName":"廖O","days":"sun","holder":"林O蕙"},
    {"district":"青一","name":"呂O娟","systemName":"潘O綱","days":"sun"}
  ],
  g2: [
    {"district":"213","name":"MOOa","systemName":"葉O雯","days":"sun"},
    {"district":"213","name":"陳O獻","systemName":"廖O明","days":"sun"},
    {"district":"223","name":"蔣O恩","systemName":"梁OO涵","days":"both"},
    {"district":"224","name":"游O恩","systemName":"王O正","days":"both"},
    {"district":"224","name":"嚴O綸","systemName":"鍾O賢","days":"both","holder":"嚴O民"}
  ],
  g3: [
    {"district":"311","name":"劉O璋","systemName":"蔡O然","days":"both"},
    {"district":"311","name":"李O從","systemName":"吳O璇","days":"sun"},
    {"district":"311","name":"林O蓮","systemName":"楊O慧","days":"sun"},
    {"district":"311","name":"温O樺","systemName":"劉O麟","days":"sun"},
    {"district":"322","name":"張O泓","systemName":"李O博","days":"both"}
  ],
  g4: [
    {"district":"413","name":"劉O罡","systemName":"彭O珍","days":"both"},
    {"district":"413","name":"劉OO吟","systemName":"李OO華","days":"both"},
    {"district":"414","name":"許O珠","systemName":"張O瑜","days":"both"},
    {"district":"415","name":"范O昕","systemName":"葉O隆","days":"both","holder":"范O年"},
    {"district":"415","name":"陳O克","systemName":"葉OO螢","days":"both"},
    {"district":"416","name":"林O玉","systemName":"陳O綱","days":"both"},
    {"district":"416","name":"VOOA","systemName":"高O鍵","days":"both"},
    {"district":"416","name":"ROOz","systemName":"陳OO好","days":"both"},
    {"district":"416","name":"陳O衛","systemName":"郭O","days":"both","holder":"ROOz"},
    {"district":"416","name":"陳O勝","systemName":"高O綾","days":"both"},
    {"district":"416","name":"黃O莉","systemName":"余O悅","days":"both","holder":"黃O興"},
    {"district":"417","name":"殷O芬","systemName":"李OO惠","days":"both"},
    {"district":"417","name":"傅O聖","systemName":"施O勝","days":"both"}
  ],
  g5: [
    {"district":"511","name":"趙O","systemName":"劉O瑗","days":"both"},
    {"district":"512","name":"吳O霖","systemName":"謝OO敏","days":"both"},
    {"district":"525","name":"尹O歆","systemName":"謝O琦","days":"both","holder":"施O宇"}
  ],
  g6: [
    {"district":"611","name":"戴O瑄","systemName":"呂O萱","days":"sun"},
    {"district":"612","name":"KOOa","systemName":"馮O晏","days":"sun"},
    {"district":"622","name":"蔡O彬","systemName":"陳O宇","days":"sun"},
    {"district":"622","name":"林O美","systemName":"何O儀","days":"both"},
    {"district":"624","name":"張O華","systemName":"莊O閔","days":"both"},
    {"district":"624","name":"蘇O慈","systemName":"武O君","days":"both"},
    {"district":"624","name":"岳O順","systemName":"葉O恩","days":"sun"},
    {"district":"624","name":"歐O珍","systemName":"柯O嬿","days":"sun"},
    {"district":"624","name":"陳O瑾","systemName":"徐O韋","days":"sun","holder":"歐O珍"},
    {"district":"624","name":"吳O","systemName":"廖O茵","days":"sun"}
  ],
  g7: [
    {"district":"712","name":"王OO容","systemName":"邱O睿","days":"both"},
    {"district":"713","name":"莊O言","systemName":"王OO伶","days":"both","holder":"莊O元"},
    {"district":"713","name":"鄭O美","systemName":"吳O鈞","days":"sat"},
    {"district":"713","name":"謝O唏","systemName":"曾O瑋","days":"both","holder":"黃O芬"},
    {"district":"713","name":"黃O芬","systemName":"衛O琴","days":"both"},
    {"district":"713","name":"鄒O珍","systemName":"蕭O瑜","days":"both"},
    {"district":"713","name":"陳O純","systemName":"吳O真","days":"both"},
    {"district":"713","name":"高O徽","systemName":"蘇O仁","days":"both"},
    {"district":"714","name":"王O慈","systemName":"黃O豪","days":"both"},
    {"district":"714","name":"富OO代","systemName":"陳O姝","days":"both"},
    {"district":"721","name":"張O聆","systemName":"鄭OO善","days":"both","holder":"林O加"},
    {"district":"721","name":"蔡O儒","systemName":"周O平","days":"both"},
    {"district":"721","name":"陳O和","systemName":"周O文","days":"both","holder":"陳O凱"},
    {"district":"722","name":"吳O毅","systemName":"劉OO淳","days":"sat","holder":"邱O潔"},
    {"district":"722","name":"邱O潔","systemName":"鍾O庭","days":"sat"},
    {"district":"722","name":"黃O彧","systemName":"鄭O純","days":"both","holder":"廖O婷"},
    {"district":"722","name":"陳O蓮","systemName":"郭O純","days":"sat"},
    {"district":"722","name":"吳O謙","systemName":"方O喬","days":"sat"},
    {"district":"724","name":"郭O慧","systemName":"王O青","days":"both"},
    {"district":"青七","name":"鄭O軒","systemName":"呂OO文","days":"both"}
  ],
  g8: [
    {"district":"811","name":"施OO棣","systemName":"駱O釵","days":"both"},
    {"district":"812","name":"黃O喬","systemName":"張O麟","days":"both"},
    {"district":"812","name":"宋O彤","systemName":"彭O麗","days":"both","holder":"宋O瑾"},
    {"district":"812","name":"宋O霆","systemName":"郭O彬","days":"both","holder":"宋O瑾"},
    {"district":"812","name":"林O道","systemName":"陳O均","days":"both"},
    {"district":"812","name":"陳O惠","systemName":"呂O熙","days":"both"}
  ]
};

const confirmedReservesByGroup = {
  g1: [
    {"district":"114","name":"邱O如","days":"both"},
    {"district":"114","name":"高O循","days":"both"},
    {"district":"青一","name":"張O苓","days":"both"}
  ],
  g2: [
    {"district":"213","name":"任OO惠","days":"both"},
    {"district":"223","name":"高OO如","days":"both"},
    {"district":"224","name":"任OO璟","days":"both"}
  ],
  g3: [
    {"district":"311","name":"王O華","days":"both"},
    {"district":"311","name":"王OO遠","days":"both"},
    {"district":"311","name":"傅O騰","days":"both"}
  ],
  g4: [
    {"district":"413","name":"蔡O惠","days":"both"},
    {"district":"414","name":"黃O彬","days":"both"},
    {"district":"415","name":"林O君","days":"both"}
  ],
  g5: [
    {"district":"511","name":"劉O瑜","days":"both"},
    {"district":"512","name":"林O妮","days":"both"},
    {"district":"525","name":"趙O意","days":"both"}
  ],
  g6: [
    {"district":"611","name":"賴OO雯","days":"both"},
    {"district":"612","name":"林O如","days":"both"},
    {"district":"622","name":"徐O蓁","days":"both"}
  ],
  g7: [
    {"district":"712","name":"邱OO盼","days":"both"},
    {"district":"714","name":"張O鴻","days":"both"},
    {"district":"722","name":"林O民","days":"both"}
  ],
  g8: [
    {"district":"812","name":"楊O甄","days":"both"},
    {"district":"812","name":"周O翔","days":"both"},
    {"district":"812","name":"郭OO雲","days":"both"}
  ]
};

function attachAttendanceNotes(groupId, rows) {
  for (const note of confirmedAttendanceByGroup[groupId] || []) {
    const candidates = rows.filter(row => {
      if (String(row.district).replace(/區$/, "") !== note.district ||
          row.name !== (note.holder || note.name)) return false;
      if (!note.holder) return true;
      return Array.isArray(row.companions) &&
        row.companions.filter(name => name === note.name).length === 1;
    });
    // Match across the entire group before the UI filters by date. Never pick
    // between two registration rows that render with the same identity.
    if (candidates.length !== 1) continue;
    const row = candidates[0];
    const days = row.sat && row.sun ? "both" : row.sat ? "sat" : row.sun ? "sun" : "";
    if (days !== note.days && !(note.holder && days === "both")) continue;
    (row.attendanceNotes ||= []).push(note);
  }
}
