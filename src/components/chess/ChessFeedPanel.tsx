import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";

type Story = { title: string; link: string; description?: string; pubDate?: string; author?: string; thumbnail?: string };
const FEED_URL = "https://api.rss2json.com/v1/api.json?rss_url=" + encodeURIComponent("https://www.chess.com/rss/news");
function clean(value = "") { return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim(); }

export function ChessFeedPanel() {
  const [stories,setStories] = useState<Story[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response=await fetch(FEED_URL,{headers:{Accept:"application/json"}});
      if(!response.ok) throw new Error("Chess news is temporarily unavailable.");
      const data=await response.json() as {status:string;items?:Story[];message?:string};
      if(data.status!=="ok"||!Array.isArray(data.items)) throw new Error(data.message||"The chess news feed could not be loaded.");
      const relevant=data.items.filter(item=>item.title&&item.link).slice(0,30);
      setStories(relevant);
    } catch(e) { setError(e instanceof Error?e.message:"Could not load chess news."); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  return <div className="space-y-5">
    <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Only the 64 squares</p><h1 className="text-3xl font-black">Chess Feed</h1><p className="text-sm text-muted-foreground">Chess news, tournaments, players and events.</p></div><button onClick={()=>void refresh()} disabled={loading} className="rounded-xl border border-border p-3" aria-label="Refresh chess news"><RefreshCw className={loading?"animate-spin":""}/></button></div>
    {loading&&<p className="rounded-xl bg-card p-6 text-center text-sm text-muted-foreground">Loading chess news…</p>}
    {error&&<div className="rounded-xl border border-border bg-card p-5 text-sm"><p>{error}</p><button onClick={()=>void refresh()} className="mt-3 font-bold text-primary">Try again</button></div>}
    {!loading&&!error&&stories.map((story,i)=><article key={story.link} className="rounded-2xl border border-border bg-card p-4"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary"><Newspaper size={14}/> Chess news</div><h2 className="mt-2 text-lg font-black leading-snug">{clean(story.title)}</h2>{story.description&&<p className="mt-2 text-sm leading-relaxed text-muted-foreground">{clean(story.description).slice(0,260)}{clean(story.description).length>260?"…":""}</p>}<div className="mt-3 flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{story.pubDate?new Date(story.pubDate).toLocaleDateString():"Latest"}{story.author?" · "+story.author:""}</span><a href={story.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold text-primary">Read story <ExternalLink size={14}/></a></div></article>)}
    {!loading&&!error&&stories.length===0&&<p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">No chess stories are available right now.</p>}
    <p className="text-center text-xs text-muted-foreground">News supplied by Chess.com RSS. Articles open on their original site.</p>
  </div>;
}
