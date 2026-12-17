// Genre-based editorial coordinates [energy, experimentation], never album measurements.
const genreMap = {
  ambient:[18,64], folk:[35,36], 'dream pop':[40,54], 'trip hop':[39,65],
  'indie pop':[48,43], 'indie rock':[58,49], 'art pop':[48,66],
  shoegaze:[55,65], electronic:[65,65], experimental:[55,90], jazz:[48,69],
  punk:[88,43], metal:[88,52], pop:[63,33], rock:[68,43],
  classical:[34,49], soul:[46,43], country:[47,31], 'hip hop':[65,55],
  techno:[85,60], drone:[15,81], 'post-rock':[48,72], dance:[82,39]
};

const releaseTypes = {1:'Album',2:'Single',3:'EP'};
function indexedRelease([id,title,artist,lead,type,date,country,releaseTags,coverId]) {
  const [artistTags=[],votes=0] = indexedArtists[lead] || [];
  const tags = [...new Set([...releaseTags,...artistTags])];
  const mapped = tags.filter(tag=>Object.hasOwn(genreMap,tag)).map(tag=>genreMap[tag]);
  function mean(dimension) {
    return mapped.length ? Math.round(mapped.reduce((sum,entry)=>sum+entry[dimension],0)/mapped.length) : null;
  }
  const origin = country === 'CA' ? 'Canada' : 'USA';
  return {id,title,artist,type:releaseTypes[type],date,year:Math.floor(date/10000),location:origin,origin,tags,coverId,
    metrics:{energy:mean(0),experimentation:mean(1),popularity:votes ? Math.min(100,Math.round(15*Math.log2(1+votes))) : null}};
}
