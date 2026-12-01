import React from "react";
import { AnimalImage, photoZoom } from "@/components/AnimalImage";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useListAnnouncements } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Heart, Leaf, Map as MapIcon, MapPin, ScanLine, MessageCircle, Megaphone, Newspaper, TriangleAlert } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Stickers } from "@/components/fun/Stickers";
import { useAppCtx } from "@/contexts/AppContext";
import { photoUrl } from "@/lib/photoUrl";

/** An animal on the home page's Most Liked list (GET /api/animals/most-liked) */
type LikedAnimal = { id: number; name: string; scientific_name: string | null; image_url: string | null; habitat: string | null; location_id: number; location_name: string; likes: number };

export default function Home() {
  const { language } = useAppCtx();
  const fil = language === "fil";
  // Most liked first (likes = visitors' favorites, the same count as the heart on each animal page)
  const { data: likedData, isLoading: animalsLoading } = useQuery({
    queryKey: ["/api/animals/most-liked"],
    queryFn: () => customFetch<LikedAnimal[]>("/api/animals/most-liked?limit=8"),
    staleTime: 30_000,
  });
  const { data: announcementsData, isLoading: announcementsLoading } = useListAnnouncements();

  const announcements = Array.isArray(announcementsData)
    ? announcementsData
    : [];

  const likedAnimals = Array.isArray(likedData) ? likedData : [];
  // Official updates from the Zoo Updates dataset (published only)
  const { data: updatesData } = useQuery({
    queryKey: ["/api/zoo-updates"],
    queryFn: () => customFetch<{ id: number; title: string; description: string; category: string; published_at: string | null }[]>("/api/zoo-updates"),
  });
  const updates = Array.isArray(updatesData) ? updatesData.slice(0, 6) : [];
  type Ann = (typeof announcements)[number] & { priority?: string; type?: string | null; image_url?: string | null; publish_at?: string | null };
  const urgent = (announcements as Ann[]).filter(a => a.priority === "urgent");

  return (
    <div className="flex flex-col min-h-screen">
      {/* Urgent announcements stay on top of everything */}
      {urgent.map(a => (
        <div key={a.id} role="alert" className="flex items-start gap-3 bg-destructive px-4 py-3 text-destructive-foreground sm:px-6">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-sm"><span className="font-bold">{a.title}:</span> {a.message}</p>
        </div>
      ))}
      {/* Hero Section */}
      <section className="relative w-full h-[80vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 bg-primary/20 backdrop-blur-sm z-10" />
        <div 
          className="absolute inset-0 bg-cover bg-center z-0" 
          // The real Manila Zoo entrance (bundled with the site), not a stock photo of an animal the zoo may not have
          style={{ backgroundImage: `url("${import.meta.env.BASE_URL}images/manila-zoo-entrance.jpg")` }}
        />
        
        <div className="absolute inset-0 z-20"><Stickers set="home" /></div>
        <div className="relative z-20 container text-center space-y-6">
          <h1 className="text-5xl md:text-7xl font-bold text-white tracking-tight drop-shadow-lg">
            {fil ? "Tuklasin ang Mailap na Puso ng Maynila" : "Discover the Wild Heart of Manila"}
          </h1>
          <p className="text-xl text-white/90 max-w-2xl mx-auto drop-shadow-md">
            {fil ? "Tuklasin ang iba't ibang tirahan, kilalanin ang mga hayop, at libutin ang zoo gamit ang aming interactive na digital na gabay." : "Explore diverse habitats, meet exotic animals, and navigate the zoo with our interactive digital guide."}
          </p>
          <div className="flex flex-wrap justify-center gap-4 pt-4">
            <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold" asChild>
              <Link href="/map">
                <MapIcon className="mr-2 h-5 w-5" /> {fil ? "Buksan ang Mapa" : "Open Interactive Map"}
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="bg-white/10 hover:bg-white/20 text-white border-white/30 backdrop-blur-md" asChild>
              <Link href="/chat">
                <MessageCircle className="mr-2 h-5 w-5" /> {fil ? "Kausapin ang Gabay" : "Chat with Guide"}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="container py-16 space-y-16">
        {/* Quick Actions */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="bg-card/50 backdrop-blur border-primary/10 hover:border-primary/30 transition-colors">
            <CardHeader>
              <MapIcon className="w-10 h-10 text-primary mb-2" />
              <CardTitle>{fil ? "Libutin ang Zoo" : "Navigate the Zoo"}</CardTitle>
              <CardDescription>{fil ? "Hanapin ang daan gamit ang interactive na mapa at pagtukoy ng lokasyon." : "Find your way around with our interactive map and location tracking."}</CardDescription>
            </CardHeader>
            <CardFooter>
              <Button variant="ghost" className="w-full justify-between" asChild>
                <Link href="/map">{fil ? "Tingnan ang Mapa" : "Explore Map"} <ArrowRight className="w-4 h-4 ml-2" /></Link>
              </Button>
            </CardFooter>
          </Card>

          <Card className="bg-card/50 backdrop-blur border-primary/10 hover:border-primary/30 transition-colors">
            <CardHeader>
              <ScanLine className="w-10 h-10 text-primary mb-2" />
              <CardTitle>{fil ? "I-scan at Matuto" : "Scan & Learn"}</CardTitle>
              <CardDescription>{fil ? "I-scan ang QR code sa mga kulungan para malaman ang mga kawili-wiling impormasyon." : "Scan QR codes at animal enclosures to learn fascinating facts."}</CardDescription>
            </CardHeader>
            <CardFooter>
              <Button variant="ghost" className="w-full justify-between" asChild>
                <Link href="/qr-scan">{fil ? "Buksan ang Scanner" : "Open Scanner"} <ArrowRight className="w-4 h-4 ml-2" /></Link>
              </Button>
            </CardFooter>
          </Card>

          <Card className="bg-card/50 backdrop-blur border-primary/10 hover:border-primary/30 transition-colors">
            <CardHeader>
              <Leaf className="w-10 h-10 text-primary mb-2" />
              <CardTitle>{fil ? "Kilalanin ang mga Hayop" : "Meet the Animals"}</CardTitle>
              <CardDescription>{fil ? "Tingnan ang listahan ng mga hayop sa zoo." : "Browse our extensive directory of wildlife residents."}</CardDescription>
            </CardHeader>
            <CardFooter>
              <Button variant="ghost" className="w-full justify-between" asChild>
                <Link href="/animals">{fil ? "Tingnan ang Listahan" : "View Directory"} <ArrowRight className="w-4 h-4 ml-2" /></Link>
              </Button>
            </CardFooter>
          </Card>
        </section>

        {/* Most liked animals, highest first */}
        <section aria-labelledby="most-liked-title">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <h2 id="most-liked-title" className="flex items-center gap-2 text-3xl font-bold tracking-tight text-foreground">
                <Heart className="h-7 w-7 shrink-0 fill-rose-500 text-rose-500" aria-hidden="true" />
                {fil ? "Mga Pinakagustong Hayop" : "Most Liked Animals"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {fil ? "Ayon sa dami ng like ng mga bisita" : "Ranked by visitors' likes"}
              </p>
            </div>
            <Button variant="link" asChild>
              <Link href="/animals">{fil ? "Tingnan lahat" : "View all"}</Link>
            </Button>
          </div>

          <ol className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {animalsLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <li key={i}>
                  <Card className="overflow-hidden">
                    <Skeleton className="aspect-[4/3] w-full" />
                    <CardHeader>
                      <Skeleton className="h-6 w-2/3" />
                      <Skeleton className="h-4 w-1/2" />
                    </CardHeader>
                  </Card>
                </li>
              ))
            ) : likedAnimals.map((animal, rank) => (
              <li key={animal.id}>
                <Link href={`/animals/${animal.id}`} className="group block h-full rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  <Card className="flex h-full flex-col overflow-hidden border-border/50 bg-card/60 backdrop-blur transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                    <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                      {animal.image_url ? (
                        <AnimalImage
                          src={animal.image_url}
                          alt={animal.name}
                          fit="whole" zoom={photoZoom(animal.name)}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Leaf className="h-12 w-12 text-muted-foreground/30" />
                        </div>
                      )}
                      <span className="absolute left-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-black/60 px-2 text-xs font-bold text-white">
                        <span className="sr-only">{fil ? "Ranggo " : "Rank "}</span>#{rank + 1}
                      </span>
                    </div>
                    <CardHeader className="flex-1 space-y-1 p-4">
                      <CardTitle className="text-lg leading-snug">{animal.name}</CardTitle>
                      <CardDescription className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{animal.location_name}</span>
                      </CardDescription>
                    </CardHeader>
                    <CardFooter className="px-4 pb-4 pt-0">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-sm font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                        <Heart className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span className="tabular-nums">{animal.likes}</span>
                        <span className="sr-only">{fil ? " na like" : animal.likes === 1 ? " like" : " likes"}</span>
                      </span>
                    </CardFooter>
                  </Card>
                </Link>
              </li>
            ))}
          </ol>
          {!animalsLoading && likedAnimals.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">{fil ? "Wala pang hayop na maipapakita." : "No animals to show yet."}</p>
          )}
        </section>

        {/* Announcements (active ones, most urgent first) */}
        {announcements && announcements.length > 0 && (
          <section className="bg-primary/5 rounded-3xl p-5 sm:p-8 border border-primary/10">
            <h2 className="text-2xl font-bold tracking-tight mb-6 text-foreground flex items-center gap-2"><Megaphone className="h-6 w-6 text-primary" /> {fil ? "Mga Anunsyo" : "Announcements"}</h2>
            <div className="grid gap-5 md:grid-cols-2">
              {(announcements as Ann[]).map((announcement) => {
                const shownOn = announcement.publish_at ?? announcement.created_at;
                return (
                  <Card key={announcement.id} className={`flex flex-col overflow-hidden bg-card ${announcement.priority === "urgent" ? "border-destructive" : announcement.priority === "high" ? "border-orange-400" : ""}`}>
                    {announcement.image_url && (
                      <div className="aspect-[16/9] overflow-hidden bg-muted">
                        <img
                          src={photoUrl(announcement.image_url, 960)}
                          alt=""
                          loading="lazy" decoding="async"
                          className="h-full w-full object-cover"
                          onError={e => {
                            // The resized copy failed: try the original once, then drop the image (the text stays)
                            const original = announcement.image_url!;
                            if (e.currentTarget.src !== original) e.currentTarget.src = original;
                            else e.currentTarget.parentElement!.style.display = "none";
                          }}
                        />
                      </div>
                    )}
                    <CardHeader className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {(announcement.priority === "urgent" || announcement.priority === "high") && (
                          <span className={`rounded-full px-2 py-0.5 font-semibold uppercase ${announcement.priority === "urgent" ? "bg-destructive text-destructive-foreground" : "bg-orange-100 text-orange-800"}`}>
                            {announcement.priority === "urgent" ? (fil ? "Mahalaga" : "Urgent") : (fil ? "Paalala" : "Important")}
                          </span>
                        )}
                        <time dateTime={shownOn} className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                          {new Date(shownOn).toLocaleDateString(fil ? "fil-PH" : "en-PH", { dateStyle: "medium" })}
                        </time>
                      </div>
                      <CardTitle className="text-xl leading-snug">{announcement.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <p className="whitespace-pre-line text-muted-foreground">{announcement.message}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* Official zoo updates */}
        {updates.length > 0 && (
          <section>
            <h2 className="mb-6 flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground"><Newspaper className="h-6 w-6 text-primary" /> {fil ? "Mga Balita ng Zoo" : "Zoo Updates"}</h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {updates.map(u => (
                <Card key={u.id} className="bg-card">
                  <CardHeader className="pb-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">{u.category}</p>
                    <CardTitle className="text-lg leading-snug">{u.title}</CardTitle>
                    {u.published_at && <CardDescription>{new Date(u.published_at).toLocaleDateString(fil ? "fil-PH" : "en-PH", { dateStyle: "medium" })}</CardDescription>}
                  </CardHeader>
                  <CardContent>
                    <p className="whitespace-pre-line text-sm text-muted-foreground">{u.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
