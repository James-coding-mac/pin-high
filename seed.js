/* Home course. Yards, par and stroke index: Albrecht Golf Guide, the tees on the current card.
   Guides disagree on small details, so check them against the card in the clubhouse. */
const SEED = [{
  id: 'brancepeth', name: 'Brancepeth Castle Golf Club', at: [-1.6493, 54.735],
  bbox: [54.7175, -1.6605, 54.7370, -1.6355], check: true,
  par: [4,3,4,4,3,5,4,4,3,3,4,5,4,4,3,5,4,4],
  si: [15,17,1,3,11,7,9,13,5,8,2,16,6,14,10,18,4,12],
  tees: [
    { name: 'Silver', rating: 68.8, slope: 124, y: [315,130,418,376,180,508,346,328,182,172,434,492,390,307,133,443,373,338] },
    { name: 'Gold', rating: 70.6, slope: 128, y: [334,134,439,396,212,543,377,332,199,192,434,506,406,320,151,467,379,352] },
    { name: 'Black', rating: 71.5, slope: 130, y: [334,155,445,403,212,591,389,332,204,204,434,550,433,320,160,480,386,360] },
    { name: 'Orange', rating: 67.3, slope: 119, y: [315,129,418,376,180,508,322,235,182,159,299,456,390,307,133,443,373,338] },
    { name: 'Green', rating: 61.5, slope: 104, y: [298,85,343,258,133,375,242,231,107,46,292,347,283,210,114,332,235,118] }
  ]
}];
// Full cards for courses whose map lacks them, by course id.
const CARDS = {
  // Alton: nine greens. Ratings are the published 18-hole figures (par 68) scaled to the front nine's par 35. Websites disagree, so check the clubhouse card.
  w666514487: { name: 'Alton Golf Club', at: [-0.98339, 51.17341],
    par: [4,4,3,5,3,4,4,4,4], si: [18,4,8,14,12,16,6,10,2],
    tees: [{ name: 'Yellow', rating: 34.8, slope: 114, y: [280,360,176,472,177,290,360,370,408] },
      { name: 'White', rating: 35.1, slope: 114, y: [287,374,180,476,181,309,367,374,413] }] },
  w21891133: { name: 'North Hants Golf Club', at: [-0.8381, 51.29365],
    par: [3,4,5,4,4,4,4,3,4,3,4,4,4,4,3,4,5,4], si: [8,4,14,16,2,12,6,18,10,11,5,1,17,7,15,3,13,9],
    tees: [{ name: 'Yellow', rating: 69.9, slope: 119, y: [194,408,480,290,432,366,412,120,416,181,363,427,319,382,151,416,480,413] },
      { name: 'White', rating: 71.4, slope: 122, y: [214,433,489,300,443,377,422,122,423,189,374,450,334,392,164,425,500,424] }] }
};
