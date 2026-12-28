// Finds words that must not appear anywhere in this repository: the names of a
// former employer and of the tools Reflux grew out of. Reflux is for general use.
//
// The list holds fingerprints, not the words, because a list of the words would
// itself be a mention. Each entry is [length, rolling hash, SHA-256] of the word
// in lower case. The rolling hash makes one pass over the whole 3 MB page cheap;
// SHA-256 then confirms a match. The last entry is a made-up word that
// reflux_mutate.sh plants to prove the scan bites.
//
// To add a word: node reflux_words.cjs "the word"
const crypto=require('crypto');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const roll=s=>{let h=0;for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return h;};
const entry=w=>[w.length,roll(w.toLowerCase()),sha(w.toLowerCase())];
const WORDS=[
  [6,-1138689117,'c8b2e7183515fcb319133bd60237da1f062b3ffd3d9615dbca63bce0318585ff'],
  [3,106491,'d14ca01a8cefdddd0dcd393f5a07b08f294d5437f1f40344a78f56adf5d7bca0'],
  [21,-2028313352,'67226889898f94424ec9a61ef2beee138a1df3321cd9ccef8ff1dae42bc92a29'],
  [10,246764449,'9cf544f3a52085fae161daca16223d5e708e9a4bacd4b49200e825b6838ec0a3'],
  [7,-1528241659,'c58a8c111d8c3a2d92cf945dfff88eb0bf0a72bc2bd05fd84d2b6024afa7b2cd'],
  [6,-878587707,'75846f0ae430cd8c6d581f90b34bb2acb259da15a573c0f7d52facf5ed1053be'],
  [10,6459833,'1cf3ad4a2da35b5ea6d1d9b3ae2676be896a3d02e6f5b662cbb6c035c962133a'],
  [22,-529814898,'4aaade472c39bc58e7e8dfd306d8baa3a07c97eafe05ad2bba0c552050bf30d4'],
];
function bannedIn(text){
  const t=text.toLowerCase(),hits=[];
  WORDS.forEach(([n,want,full],k)=>{
    let top=1;for(let i=1;i<n;i++)top=Math.imul(top,31);
    let h=roll(t.slice(0,n));
    for(let i=0;i+n<=t.length;i++){
      if(h===want&&sha(t.substr(i,n))===full){hits.push('word '+(k+1)+' at character '+i);break;}
      h=(Math.imul(h-Math.imul(t.charCodeAt(i),top),31)+t.charCodeAt(i+n))|0;
    }
  });
  return hits;
}
module.exports={bannedIn,count:WORDS.length};
if(require.main===module)console.log(JSON.stringify(entry(process.argv[2]||'')));
