// ---- 4. The backbone leaves ----

=== m4_doc
本期配合度表揚 #doc
{ overload_compliance >= 60:
  一、主井站配合度 <compliance>，獲選為全流域模範。 #paper
- else:
  一、主井站配合度 <compliance>，仍獲選為模範。無其他候選單位。 #paper
}
二、模範單位應負示範之責。 #paper
三、獎勵內容：繼續示範。 #paper
總流域治理議會　議會調度官 #seal
+ [簽收]
+ [簽收，婉拒獎勵]
  ~ objections = objections + 1
  獎勵恕不受理婉拒。 #council
- -> END

=== m4_brief
三條防線，都是老周的班在守。 #lin
今天都有到。 #zhou
{
- chain_holds() and evidence() == 3:
  稽核鏈三份都在。要什麼時候公開，你決定。 #mist
- chain_holds():
  稽核鏈湊到 <evidence> 份。要什麼時候公開，你決定。 #mist
- else:
  稽核鏈中間斷了。現在公開，有六到七成會被講成誤會。 #mist
}
{ chain_holds() and objections >= 3:
  你寫過 <objections> 次意見，每一張都有編號，這也算證據。 #mist
}
先守住。 #lin
-> END

=== m4_open
北線、中線、南線，人都到了。 #zhou
-> END

=== m4_farewell
協防就到今天，我這班要撤了。閥門都幫你上好油了。 #zhou
什麼時候走？ #lin
{ reading("stay") > 0:
  現在。留 <stay> 個給你，他們自願的。三條線不要一個人扛。 #zhou
- else:
  現在。三條線不要一個人扛。 #zhou
}
-> END

=== m4_left
{ ally_trust >= 2:
  問題出在那張表，跟你沒關係。你自己也知道。 #zhou
- else:
  能撐到這裡，差不多了啦。 #zhou
}
這段時間，謝謝你。 #lin
-> END

=== m4_courtesy
~ order("tone", "green")
辛苦了！最近還好嗎？有什麼需要都可以跟我們說喔。 #council
我們一直都很重視你。關懷補給箱已經在路上囉。 #council
~ order("crate", 0)
-> END

=== m4_crate
補給內容：數據 5、貼紙 1、滿意度問卷 1。 #audit
問卷只有兩個選項：滿意、非常滿意。 #mist
-> END

=== m4_redline
~ order("tone", "red")
全域最低承載紅線警報。三條防線即刻轉由主井站承擔。 #audit
能者多勞，這是對你的肯定。 #council
第七保留站負荷：0。持續籌備中。 #audit
三條線，總共百分之三百。<deploy> 秒後交接，先把人分好。 #lin
{ chain_holds():
  車開到主井旁邊，就能公開稽核鏈。我這邊好了。 #mist
  這本帳，你只打算留著自己看嗎？ #eos
- else:
  稽核鏈不完整，這次只能守。 #mist
}
-> END

=== m4_tripped
<line>跳線。請主井站加強自我管理。 #audit
-> END

=== m4_under
承載低於紅線。請主井站提出說明。 #audit
-> END

=== m4_publish
開始上傳。守住的線越多，傳得越快。 #lin
請先停下來，這樣觀感不好。 #council
-> END

=== m4_plea
{ reading("plea"):
- 1: 名單僅供內部參考，請勿過度解讀。 #council
- else: ~ order("tone", "green")
     有話好說嘛。你想要哪個獎？ #council
}
-> END

=== m4_broken
車離開主井，上傳斷了。 #lin
-> END

=== m4_public
稽核鏈已公開。流入等於流出加上儲存變化，誤差 0。 #audit
~ order("levy", 0)
~ order("cut", 0)
稅率歸零，負荷照實際分。 #lin
四個站都看到了，應該會來三到四個。 #mist
{ ally_trust >= 2:
  有看到。我在路上了，這次是我自願的。 #zhou
  ~ order("return", 0)
}
-> END

=== m4_hub
中樞靠兩座中繼站供電，這兩座我們自己拆。 #lin
中樞在東南邊，盟軍先過去等。中繼站一斷就動手。 #lin
-> END

=== m4_unplugged
中繼站都斷了，中樞沒電。大家一起上。 #lin
-> END

=== m4_won_a
紅線警報解除。主井站表現符合預期。預期已上調。 #audit
-> END

=== m4_won_b
調度中樞停止運作。目前無待辦事項。 #audit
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
調度中樞已重新接線，稅率恢復 15%。 #audit
-> END

=== m4_ending_a
{ reading("trips") == 0:
  三條防線撐到最後，一次都沒跳。 #note
- else:
  三條防線跳了 <trips> 次，最後一秒還是撐住了。 #note
}
報表上寫：投入人力，零。 #note
下一期，預計改守四條。 #note
-> END

=== m4_ending_b
流入等於流出，加上存起來的水。 #note
第七保留站的負荷，第一次不是零。 #note
沒有人領獎，水位倒是慢慢回來了。 #note
-> END
