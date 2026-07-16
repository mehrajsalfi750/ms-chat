"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "../firebase";
import { signOut, onAuthStateChanged } from "firebase/auth";
import { 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  serverTimestamp,
  doc,
  updateDoc,
  arrayUnion,
  where,
  getDocs
} from "firebase/firestore";

interface Message {
  id: string;
  text: string;
  uid: string;
  username: string;
  createdAt: any;
  fileData?: string; 
  fileType?: "image" | "video" | null;
}

interface UserProfile {
  uid: string;
  email: string;
  username: string;
  uniqueId: string;
  friends: string[];
}

export default function ChatPage() {
  const router = useRouter();
  const [myProfile, setMyProfile] = useState<UserProfile | null>(null);
  const [friendsList, setFriendsList] = useState<UserProfile[]>([]);
  const [activeChatUser, setActiveChatUser] = useState<UserProfile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [searchFriendId, setSearchFriendId] = useState("");
  const [friendError, setFriendError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (!currentUser) {
        router.push("/");
      } else {
        const unsubscribeProfile = onSnapshot(doc(db, "users", currentUser.uid), (docSnap) => {
          if (docSnap.exists()) {
            setMyProfile(docSnap.data() as UserProfile);
          }
        });
        return () => unsubscribeProfile();
      }
    });
    return () => unsubscribeAuth();
  }, [router]);

  useEffect(() => {
    if (!myProfile || !myProfile.friends || myProfile.friends.length === 0) {
      setFriendsList([]);
      return;
    }
    const q = query(collection(db, "users"), where("uid", "in", myProfile.friends));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const friends: UserProfile[] = [];
      snapshot.forEach((doc) => {
        friends.push(doc.data() as UserProfile);
      });
      setFriendsList(friends);
    });
    return () => unsubscribe();
  }, [myProfile]);

  const getChatRoomId = (uid1: string, uid2: string) => {
    return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
  };

  useEffect(() => {
    if (!myProfile || !activeChatUser) {
      setMessages([]);
      return;
    }
    const roomId = getChatRoomId(myProfile.uid, activeChatUser.uid);
    const q = query(
      collection(db, "chatRooms", roomId, "messages"),
      orderBy("createdAt", "asc"),
      limit(55)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Message[];
      setMessages(fetched);
    });
    return () => unsubscribe();
  }, [myProfile, activeChatUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFriendError("");
    const targetId = searchFriendId.trim().toLowerCase();

    if (!myProfile || !targetId) return;
    if (targetId === myProfile.uniqueId.toLowerCase()) {
      setFriendError("You can't add yourself!");
      return;
    }

    try {
      const q = query(collection(db, "users"), where("uniqueId", "==", targetId));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        setFriendError("User ID not found.");
        return;
      }

      const targetUserData = querySnapshot.docs[0].data() as UserProfile;

      await updateDoc(doc(db, "users", myProfile.uid), { friends: arrayUnion(targetUserData.uid) });
      await updateDoc(doc(db, "users", targetUserData.uid), { friends: arrayUnion(myProfile.uid) });
      setSearchFriendId("");
    } catch (err) {
      setFriendError("Failed to add friend.");
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !myProfile || !activeChatUser) return;

    const roomId = getChatRoomId(myProfile.uid, activeChatUser.uid);
    try {
      await addDoc(collection(db, "chatRooms", roomId, "messages"), {
        text: newMessage,
        uid: myProfile.uid,
        username: myProfile.username,
        createdAt: serverTimestamp(),
      });
      setNewMessage("");
    } catch (error) {
      console.error(error);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !myProfile || !activeChatUser) return;

    if (file.size > 800000) {
      alert("File is too large! Choose an asset under 800KB.");
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();

    reader.onload = async () => {
      const base64String = reader.result as string;
      const detectedType = file.type.startsWith("video/") ? "video" : "image";
      const roomId = getChatRoomId(myProfile.uid, activeChatUser.uid);

      try {
        await addDoc(collection(db, "chatRooms", roomId, "messages"), {
          text: `Sent a ${detectedType}`,
          uid: myProfile.uid,
          username: myProfile.username,
          createdAt: serverTimestamp(),
          fileData: base64String,
          fileType: detectedType
        });
      } catch (err) {
        console.error(err);
      } finally {
        setIsUploading(false);
      }
    };

    reader.readAsDataURL(file);
  };

  if (!myProfile) return <div className="p-6 text-center text-gray-500">Syncing Profile...</div>;

  return (
    <main className="min-h-screen bg-slate-100 flex h-screen overflow-hidden">
      <aside className="w-80 bg-white border-r flex flex-col h-full">
        <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-gray-950 text-md truncate">{myProfile.username}</h2>
            <p className="text-xs text-blue-600 font-mono font-semibold select-all">{myProfile.uniqueId}</p>
          </div>
          <button
            onClick={() => signOut(auth)}
            className="bg-gray-200 hover:bg-gray-300 text-gray-750 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
          >
            Logout
          </button>
        </div>

        <div className="p-3 border-b">
          <form onSubmit={handleAddFriend} className="flex gap-2">
            <input
              type="text"
              placeholder="Enter user#1234"
              value={searchFriendId}
              onChange={(e) => setSearchFriendId(e.target.value)}
              className="flex-1 border text-xs text-gray-950 rounded-lg px-2.5 py-2 outline-none focus:ring-1 focus:ring-blue-500 border-gray-300"
            />
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-2 rounded-lg font-bold">
              Add
            </button>
          </form>
          {friendError && <p className="text-[10px] text-red-500 mt-1 font-medium">{friendError}</p>}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <h3 className="text-[10px] font-bold text-gray-400 px-3 uppercase tracking-wider my-2">Friends List</h3>
          {friendsList.length === 0 ? (
            <p className="text-xs text-gray-400 px-3 py-2 italic">No friends added yet.</p>
          ) : (
            friendsList.map((f) => (
              <button
                key={f.uid}
                onClick={() => setActiveChatUser(f)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition text-sm ${
                  activeChatUser?.uid === f.uid ? "bg-blue-50 text-blue-700 font-semibold" : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold uppercase text-xs">
                  {f.username[0]}
                </div>
                <div className="truncate">
                  <p className="truncate font-semibold text-gray-850">{f.username}</p>
                  <p className="text-[10px] text-gray-400 truncate">{f.uniqueId}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      <section className="flex-1 flex flex-col h-full bg-slate-50">
        {activeChatUser ? (
          <>
            <header className="bg-white shadow-sm px-6 py-3.5 border-b flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold uppercase text-xs">
                  {activeChatUser.username[0]}
                </div>
                <div>
                  <h1 className="text-sm font-bold text-gray-900">{activeChatUser.username}</h1>
                  <p className="text-[10px] text-gray-400">{activeChatUser.uniqueId}</p>
                </div>
              </div>
              <div className="flex gap-2 text-lg">
                <button className="p-1.5 text-gray-400 hover:text-blue-600 transition" title="Audio Call Feature Coming">📞</button>
                <button className="p-1.5 text-gray-400 hover:text-blue-600 transition" title="Video Call Feature Coming">🎥</button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {messages.map((msg) => {
                const isMe = msg.uid === myProfile.uid;
                return (
                  <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                    <span className="text-[10px] text-gray-400 mb-0.5 px-1">{isMe ? "You" : msg.username}</span>
                    <div className={`max-w-xs md:max-w-md rounded-2xl p-2 shadow-sm text-sm ${
                      isMe ? "bg-blue-600 text-white rounded-br-none" : "bg-white text-gray-900 rounded-bl-none border"
                    }`}>
                      {msg.fileType === "image" && msg.fileData && (
                        <img src={msg.fileData} alt="Shared attachment" className="rounded-xl max-w-full h-auto mb-1 max-h-60 object-cover" />
                      )}
                      {msg.fileType === "video" && msg.fileData && (
                        <video src={msg.fileData} controls className="rounded-xl max-w-full h-auto mb-1 max-h-60" />
                      )}
                      {!msg.fileType && <p className="px-2 py-0.5">{msg.text}</p>}
                    </div>
                  </div>
                );
              })}
              {isUploading && <p className="text-xs text-gray-400 italic text-center animate-pulse">Processing asset attachment...</p>}
              <div ref={messagesEndRef} />
            </div>

            <footer className="bg-white border-t p-4">
              <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto flex gap-3">
                <input 
                  type="file" 
                  accept="image/*,video/*" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  className="hidden" 
                />
                <button 
                  type="button" 
                  onClick={() => fileInputRef.current?.click()} 
                  className="bg-gray-100 hover:bg-gray-200 text-gray-500 rounded-xl px-4 text-xl border border-gray-200"
                >
                  📎
                </button>
                <input
                  type="text"
                  placeholder={`Message ${activeChatUser.username}...`}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-950 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-semibold text-sm transition">
                  Send
                </button>
              </form>
            </footer>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
            <p className="text-sm font-medium">Add a friend using their Unique tag ID to start chatting!</p>
          </div>
        )}
      </section>
    </main>
  );
}
