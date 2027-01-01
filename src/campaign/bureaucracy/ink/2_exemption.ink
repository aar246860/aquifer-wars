// ---- 2. The white shield, and the work that goes round it ----

=== m2_doc
緊急過載外推任務說明 #doc
一、議會每 90 秒得指派緊急任務，由主井站承接。 #paper
二、任務包含額外供水與故障節點接管。 #paper
三、第七保留站尚在籌備，免除一切分攤。期限另訂。 #paper
四、如有困難，請自行克服。 #paper
總流域治理議會　議會調度官 #seal
+ [簽收]
+ [簽收，詢問籌備期限]
  ~ objections = objections + 1
  籌備期限仍在籌備。 #council
- -> END

=== m2_brief
橋交給我，你顧後面。 #zhou
第七保留站電力滿格。 #lin
滿的還在籌備。那我的便當也在籌備。 #zhou
表報負載是零，實際我抓四到六成。側錄三份就能證明。 #mist
任務一派下來，他們就偷偷進水。那時候才錄得到。 #mist
任務跟側錄，人手只夠一件半。 #lin
-> END

=== m2_open
橋頭到了，開工。 #zhou
-> END

=== m2_task
{ reading("task"):
- 1: 緊急任務：<node> 過載，請主井站支援。 #council
- 2: { reading("missed") > 0:
      前案逾時，追加一件以資改善：<node>。 #council
    - else:
      前案成效良好，追加一件：<node>。 #council
    }
- 3: 原屬第七保留站，因籌備中改由主井站辦理：<node>。 #council
- else: 最後一件。本季的最後一件：<node>。 #council
}
-> END

=== m2_first_task
三個人守二十秒，它就會安靜。 #lin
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
這件我來，你去忙你的。 #zhou
-> END

=== m2_lent
~ overload_compliance = reading("compliance")
代辦完成。績效已登錄：第七保留站。 #audit
人是我派的，獎是他們領的。 #zhou
-> END

=== m2_listed
配合度不足，已列管。維運稅 20%，南側警戒停止服務。 #audit
~ order("levy", 20)
-> END

=== m2_log
~ audit_logs_collected = reading("logs")
{ reading("logs"):
- 1: 第一份。表報是零，實測四成上下。 #mist
- 2: 第二份。跟主井站的抽水同步，七到八成把握。 #mist
     你抽水，他們充電。管線接得真漂亮。 #zhou
- else: 三份齊了，九成把握。 #mist
     砌過很多牆，沒看過這麼白的。 #zhou
}
-> END

=== m2_surge
保留站開始進水。側錄點「<tap>」開了。 #lin
-> END

=== m2_disturbed
巡邏靠近，先停。 #lin
-> END

=== m2_scout_down
車沒了，錄到的還在。再派一台就好。 #mist
-> END

=== m2_strained
橋快頂不住了，過來兩個！ #zhou
-> END

=== m2_won
~ audit_logs_collected = reading("logs")
~ overload_compliance = reading("compliance")
全數任務結案。第七保留站績效特優。 #council
{ audit_logs_collected >= 3:
  側錄三份，已封存。 #mist
- else:
  橋還在。人累了。 #zhou
}
-> END

=== m2_lost_hall
主堡沒了。 #lin
-> END

=== m2_lost_bridge
橋沒守住，大家先退！ #zhou
-> END

=== m2_evening
{ audit_logs_collected >= 3:
  流進去的，跟主井站流出去的，對得上。 #lin
  表報寫零，實測四到六成。 #mist
- else:
  { audit_logs_collected > 0:
    側錄只有 <logs> 份，湊不成證據。 #mist
  - else:
    沒有側錄。他們說是零，就是零。 #mist
  }
}
班上連站了三輪，沒換過手。 #zhou
明天認證日，稽查也是明天。 #lin
你說，留還是休？ #zhou
+ [讓老周的班先休息]
  ~ ally_trust = ally_trust + 1
  ~ anvil_stays = false
  記著了。東西我先幫你上好油。 #zhou
+ [請他再撐一關]
  ~ anvil_stays = true
  行。鐵砧號停你門口。 #zhou
- -> END
