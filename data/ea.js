// ea: [id, name, start, end, opts]. See data/regions.js for the format.
DATA.ea=[
['qing','Qing China',null,'1912-02-12',{aka:'Qing dynasty, Chinese Empire, Manchu',q:'Q8733'}],
['taiping','Taiping Heavenly Kingdom','1851-01-11','1864-07-19',{f:['qing'],t:['qing'],lim:1,q:'Q3486676',aka:'Taiping Rebellion, Hong Xiuquan'}],
['formosa','Republic of Formosa','1895-05-25','1895-10-21',{f:['qing'],t:['japan'],lim:1,q:'Q319881',aka:'Taiwan Republic',note:'Proclaimed on Taiwan to resist its cession to Japan.'}],
['roc','Republic of China','1912-01-01',null,{f:['qing'],n:[['1912-01-01','Republic of China'],['1949-12-07','Taiwan (Republic of China)']],aka:'Taiwan, ROC, Kuomintang',note:'Government moved to Taiwan in 1949; lost the UN seat in 1971 and is now recognized by about a dozen states.',q:'Q865'}],
['prc','China',"1949-10-01",null,{f:['roc'],aka:"People's Republic of China, PRC",q:'Q148'}],
['mongolia','Mongolia','1911-12-29',null,{f:['qing'],n:[['1911-12-29','Bogd Khanate of Mongolia'],['1924-11-26',"Mongolian People's Republic"],['1992-02-13','Mongolia']],aka:'Outer Mongolia',q:'Q711'}],
['tibet','Tibet','1913-02-13','1951-05-23',{f:['qing'],t:['prc'],lim:1,note:'De facto independent; not formally recognized by other states.'}],
['manchukuo','Manchukuo','1932-03-01','1945-08-18',{f:['roc'],t:['roc'],lim:1,note:'Japanese puppet state in Manchuria.',aka:'Manchuria'}],
['dzungar','Dzungar Khanate',null,'1757',{t:['qing'],q:'Q1923401',aka:'Zunghar, Oirat, Dzungaria, Xinjiang',note:'Destroyed by the Qing conquest of 1755–57.'}],
['japan','Japan',null,null,{n:[[null,'Tokugawa shogunate'],['1868-01-03','Empire of Japan'],['1947-05-03','Japan']],aka:'Empire of Japan, Tokugawa, Meiji',q:'Q17'}],
['ezo','Republic of Ezo','1869-01-27','1869-06-27',{f:['japan'],t:['japan'],lim:1,q:'Q714006',aka:'Hokkaido, Boshin War'}],
['ryukyu','Ryukyu Kingdom',null,'1879-04-04',{t:['japan'],q:'Q28025',aka:'Okinawa, Loochoo',note:'A tributary of both China and Satsuma; annexed by Japan as Okinawa Prefecture.'}],
['korea1','Korean Empire',null,'1910-08-29',{t:['japan'],n:[[null,'Joseon'],['1897-10-12','Korean Empire']],aka:'Joseon, Korea',q:'Q28233'}],
['skorea','South Korea','1948-08-15',null,{f:['japan'],r:'korea1',aka:'Republic of Korea, ROK',q:'Q884'}],
['nkorea','North Korea','1948-09-09',null,{f:['japan'],aka:"Democratic People's Republic of Korea, DPRK",q:'Q423'}]
];
