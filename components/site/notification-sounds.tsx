"use client";
import {useEffect} from "react";
import {installNotificationSounds} from "@/lib/notifications/sound";

export default function NotificationSounds(){
 useEffect(()=>installNotificationSounds(),[]);
 return null;
}
