// ---- 2. The white shield, and the work that goes round it ----

=== m2_doc
緊急過載外推任務說明 #doc
一、議會每 90 秒得指派緊急任務一件，由主井站承辦。 #paper
二、任務內容為額外供水及接管故障節點。 #paper
三、第七保留站尚在籌備，免予分攤。籌備期限另訂。 #paper
四、如有困難，請自行克服。 #paper
總流域治理議會　議會調度官 #seal
+ [簽收]
+ [簽收，詢問籌備期限]
  ~ objections = objections + 1
  籌備期限尚在籌備中。 #council
- -> END

=== m2_brief
橋我來守，你顧後面。 #zhou
第七保留站，電是滿的。 #lin
電都滿了還在籌備？那我便當也還在籌備啦。 #zhou
他們報的負載是零，我抓實際有四到六成。側錄三份就能證明。 #mist
任務一派下來，他們就會偷偷進水，要那時候才錄得到。 #mist
又要出任務又要側錄，人手只夠做一件半。 #lin
-> END

=== m2_open
到橋頭了，來，開始。 #zhou
-> END

=== m2_task
{ reading("task"):
- 1: 緊急任務：<node> 過載，請主井站支援。 #council
- 2: { reading("missed") > 0:
      前案逾時，加派一件以資改進：<node>。 #council
    - else:
      前案成效良好，再加派一件：<node>。 #council
    }
- 3: 本件原屬第七保留站，因尚在籌備，改由主井站辦理：<node>。 #council
- else: 最後一件。本季最後一件：<node>。 #council
}
-> END

=== m2_first_task
派三個人去守，二十秒就會停。 #lin
-> END

=== m2_done
~ overload_compliance = reading("compliance")
任務完成。績效已登錄：第七保留站。 #audit
-> END

=== m2_expired
~ overload_compliance = reading("compliance")
任務逾時。配合度下修為 <compliance>。 #audit
-> END

=== m2_lend
{ ally_trust > 0:
  ~ ally_trust = ally_trust - 1
}
這件我來啦，你去忙你的。 #zhou
-> END

=== m2_lent
~ overload_compliance = reading("compliance")
代辦完成。績效已登錄：第七保留站。 #audit
我派人去做，結果獎是他們在領。 #zhou
-> END

=== m2_listed
配合度不足，已列管。維運稅調為 20%，南側警戒暫停服務。 #audit
~ order("levy", 20)
-> END

=== m2_log
~ audit_logs_collected = reading("logs")
{ reading("logs"):
- 1: 第一份。他們報零，實測大概四成。 #mist
- 2: 第二份。跟主井站抽水的時間對得上，七到八成把握。 #mist
     你在抽水，他們在充電。管線還真會接。 #zhou
- else: 三份都齊了，九成把握。 #mist
     我砌牆砌這麼久，還沒看過這麼白的。 #zhou
}
-> END

=== m2_surge
保留站在進水了。側錄點「<tap>」可以錄。 #lin
-> END

=== m2_disturbed
巡邏過來了，先停。 #lin
-> END

=== m2_scout_down
車沒了，錄到的都還在。再派一台就好。 #mist
-> END

=== m2_strained
橋快守不住了，來兩個人幫忙！ #zhou
-> END

=== m2_won
~ audit_logs_collected = reading("logs")
~ overload_compliance = reading("compliance")
任務全數結案。第七保留站績效特優。 #council
{ audit_logs_collected >= 3:
  三份側錄都封存好了。 #mist
- else:
  橋有守住，人都累壞了。 #zhou
}
-> END

=== m2_lost_hall
主堡沒了。 #lin
-> END

=== m2_lost_bridge
橋守不住了，大家先退！ #zhou
-> END

=== m2_evening
{ audit_logs_collected >= 3:
  流進他們那邊的，跟主井站流出去的，數字對得上。 #lin
  他們報零，實測四到六成。 #mist
- else:
  { audit_logs_collected > 0:
    側錄只有 <logs> 份，還不夠當證據。 #mist
  - else:
    沒有錄到。他們說零，我們也只能認。 #mist
  }
}
我們這班連站三輪，都沒人來換。 #zhou
明天是認證日，稽查也排在明天。 #lin
你講一句，要留還是要休？ #zhou
+ [讓老周的班先休息]
  ~ ally_trust = ally_trust + 1
  ~ anvil_stays = false
  好，我記著。東西我先幫你上好油。 #zhou
+ [請他再撐一關]
  ~ anvil_stays = true
  好啦。鐵砧號就停你門口。 #zhou
- -> END
