/* Home course. Yards, par and stroke index: golfpass.com (stored copy, Nov 2026).
   Published ratings disagree between sites, so check them against the card in the clubhouse. */
const SEED = [{
  id: 'brancepeth', name: 'Brancepeth Castle Golf Club', at: [-1.6493, 54.735],
  bbox: [54.7175, -1.6605, 54.7370, -1.6355], check: true,
  par: [4,3,4,4,3,5,4,4,3,3,4,5,4,4,3,5,4,4],
  si: [15,17,1,3,11,7,9,13,5,8,2,16,6,14,10,18,4,12],
  tees: [
    { name: 'White', rating: 70.6, slope: 128, y: [333,132,449,386,218,549,386,332,200,190,434,510,407,321,157,482,386,349] },
    { name: 'Yellow', rating: 69.0, slope: 128, y: [330,151,440,395,209,538,381,327,195,190,434,499,402,311,152,477,380,349] },
    { name: 'Blue', rating: 71.5, slope: 130, y: [333,154,449,395,218,583,391,332,204,201,434,550,437,321,162,482,390,349] }
  ]
}];
