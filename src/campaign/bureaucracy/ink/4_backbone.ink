// ---- 4. The backbone leaves ----

=== m4_doc
本期配合度表揚 #doc
{ overload_compliance >= 60:
  一、主井站配合度 <compliance>，列為全流域榜樣。 #paper
- else:
  一、主井站配合度 <compliance>，仍列為榜樣。無其他候選單位。 #paper
}
二、榜樣應承擔示範責任。 #paper
三、獎勵內容：繼續示範。 #paper
總流域治理議會　議會調度官 #seal
+ [簽收]
+ [簽收，婉拒獎勵]
  ~ objections = objections + 1
  獎勵不得婉拒。 #council
- -> END

=== m4_brief
三條防線，都是老周的班。 #lin
今天都在。 #zhou
{
- chain_holds() and evidence() == 3:
  稽核鏈三份都在。什麼時候公開，你決定。 #mist
- chain_holds():
  稽核鏈湊到 <evidence> 份。什麼時候公開，你決定。 #mist
- else:
  稽核鏈斷在中間。現在公開，六到七成會被說成誤會。 #mist
}
{ chain_holds() and objections >= 3:
  你寫過 <objections> 次意見，每張都有編號，也算證據。 #mist
}
先守。 #lin
-> END

=== m4_open
北線、中線、南線，都到位。 #zhou
-> END

=== m4_farewell
協防到今天，我的班要撤了。閥門都上過油。 #zhou
什麼時候？ #lin
{ reading("stay") > 0:
  現在。留 <stay> 個給你，自願的。別一個人扛三條。 #zhou
- else:
  現在。別一個人扛三條。 #zhou
}
-> END

=== m4_left
{ ally_trust >= 2:
  不是你的問題，是那張表。你心裡有數。 #zhou
- else:
  撐到這裡，差不多了。 #zhou
}
這段時間，謝了。 #lin
-> END

=== m4_courtesy
~ order("tone", "green")
辛苦了！最近還好嗎？有什麼需要都可以說喔。 #council
我們一直很重視你。關懷補給箱已經在路上了。 #council
~ order("crate", 0)
-> END

=== m4_crate
補給內容：數據 5、貼紙 1、滿意度問卷 1。 #audit
問卷只有兩個選項：滿意，非常滿意。 #mist
-> END

=== m4_redline
~ order("tone", "red")
全域最低承載紅線警報。三條防線即刻轉由主井站承擔。 #audit
能者多勞，這是肯定。 #council
第七保留站負荷：0。持續籌備中。 #audit
三條線，百分之三百。<deploy> 秒交接，先分人。 #lin
{ chain_holds():
  車開到主井旁就能公開稽核鏈。我這邊準備好了。 #mist
  這本帳，你打算只給自己看嗎？ #eos
- else:
  手上的鏈不完整。這次只能守。 #mist
}
-> END

=== m4_tripped
<line>跳線。請主井站加強自我管理。 #audit
-> END

=== m4_under
承載低於紅線。請主井站解釋。 #audit
-> END

=== m4_publish
開始送。守住的線越多，送得越快。 #lin
請停止。這會影響觀感。 #council
-> END

=== m4_plea
{ reading("plea"):
- 1: 名單屬內部參考，不宜過度解讀。 #council
- else: ~ order("tone", "green")
     我們可以談談。你想要什麼獎項？ #council
}
-> END

=== m4_broken
車離開主井，上傳中斷。 #lin
-> END

=== m4_public
稽核鏈已公開。流入等於流出加上儲存變化，誤差 0。 #audit
~ order("levy", 0)
~ order("cut", 0)
稅率歸零，負荷照實分。 #lin
四座站都看到了，三到四座會來。 #mist
{ ally_trust >= 2:
  看到了。人在路上，這次算自願的。 #zhou
  ~ order("return", 0)
}
-> END

=== m4_hub
中樞靠兩座中繼站供電。這兩座，我們自己拆。 #lin
中樞在東南，盟軍先過去等。中繼一斷就動手。 #lin
-> END

=== m4_unplugged
中繼站全斷。中樞沒電了，一起上。 #lin
-> END

=== m4_won_a
紅線警報解除。主井站表現符合預期。預期已上調。 #audit
-> END

=== m4_won_b
調度中樞停止運作。無待辦事項。 #audit
-> END

=== m4_lost_hall
主堡沒了。 #lin
-> END

=== m4_lost_line
承載低於紅線過久。責任歸屬：主井站。 #audit
-> END

=== m4_lost_zero
承載歸零。責任歸屬：主井站。 #audit
-> END

=== m4_lost_hub
調度中樞重新接線。稅率恢復 15%。 #audit
-> END

=== m4_ending_a
{ reading("trips") == 0:
  三條防線撐到了最後，一次都沒跳。 #note
- else:
  三條防線跳過 <trips> 次。最後一秒，還站著。 #note
}
報表上，這件事花了零個人。 #note
下一期的預期，是四條。 #note
-> END

=== m4_ending_b
流入等於流出，加上存下來的。 #note
第七保留站的負荷，第一次不是零。 #note
沒有人領獎。水位開始回升。 #note
-> END
